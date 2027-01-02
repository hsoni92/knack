#!/usr/bin/env bash
# Knack curl installer — public clone to ~/.knack, shell inject, GitHub onboard.
#
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/hsoni92/knack/main/install/bootstrap.sh | bash
#
# Env overrides:
#   KNACK_REPO=https://github.com/hsoni92/knack.git
#   KNACK_REF=main
#   KNACK_INSTALL_DIR=$HOME/.knack
#   KNACK_SKIP_ONBOARD=1          — skip `knack onboard` at end
#   KNACK_OAUTH_CLIENT_ID / KNACK_OAUTH_CLIENT_SECRET — required for onboard

set -euo pipefail

KNACK_REPO="${KNACK_REPO:-https://github.com/hsoni92/knack.git}"
KNACK_REF="${KNACK_REF:-main}"
INSTALL_DIR="${KNACK_INSTALL_DIR:-$HOME/.knack}"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

if ! command -v git >/dev/null 2>&1; then
  echo "knack-install: git is required." >&2
  exit 1
fi

if [ -d "$INSTALL_DIR/.git" ] && [ "${KNACK_INSTALL_FORCE:-}" != "1" ]; then
  echo "knack-install: $INSTALL_DIR already exists. Set KNACK_INSTALL_FORCE=1 to replace." >&2
  exit 1
fi

echo "Cloning Knack (${KNACK_REF})…"
git clone --depth 1 --branch "$KNACK_REF" "$KNACK_REPO" "$TMP_DIR/knack"

if [ -d "$INSTALL_DIR" ]; then
  rm -rf "$INSTALL_DIR"
fi
mv "$TMP_DIR/knack" "$INSTALL_DIR"
export RC_DIR="$INSTALL_DIR"

# shellcheck source=dependency-checks.sh
. "$INSTALL_DIR/install/dependency-checks.sh"
echo "Ensuring system dependencies (nvm, Node ${REQUIRED_NODE_MAJOR:-24}, go-task, …)…"
ensure_system_dependencies
_knack_activate_node 2>/dev/null || true
if ! command -v node >/dev/null 2>&1; then
  echo "knack-install: Node.js ${REQUIRED_NODE_MAJOR:-24}+ is required (nvm install failed or unavailable)." >&2
  exit 1
fi
node_major="$(node -v 2>/dev/null | sed -n 's/^v\([0-9]*\).*/\1/p')"
if [[ -z "$node_major" || "$node_major" -lt "${REQUIRED_NODE_MAJOR:-24}" ]]; then
  echo "knack-install: Node.js ${REQUIRED_NODE_MAJOR:-24}+ is required (found: $(node -v 2>/dev/null || echo none))." >&2
  exit 1
fi

# shellcheck source=pnpm-ensure.sh
. "$INSTALL_DIR/install/pnpm-ensure.sh"
echo "Installing JS dependencies (pnpm)…"
_knack_pnpm_install "$INSTALL_DIR/js"

# --- Shell inject (same dual-mode block as install-main) ---
if [ -n "${ZSH_VERSION:-}" ] || case "${SHELL:-}" in *zsh*) true ;; *) false ;; esac; then
  RC_FILE="$HOME/.zshrc"
  RC_NAME=".zshrc"
else
  RC_FILE="$HOME/.bashrc"
  RC_NAME=".bashrc"
fi

KNACK_DUAL_MARKER='js/cli-middleware.js'
if [ -f "$RC_FILE" ] && grep -q "$KNACK_DUAL_MARKER" "$RC_FILE"; then
  echo "knack() already present in ~/$RC_NAME — skipped inject."
else
  {
    echo ""
    echo "# Knack CLI (dual-mode: bare knack loads shell; knack <cmd> runs Node CLI)"
    echo "# ----------"
    echo 'RC_DIR="${RC_DIR:-$HOME/.knack}"'
    echo "function knack() {"
    echo '  export RC_DIR="${RC_DIR:-$HOME/.knack}"'
    echo '  if [ $# -eq 0 ]; then'
    echo '    if [ -f "$RC_DIR/shell/loader.sh" ]; then'
    echo '      source "$RC_DIR/shell/loader.sh"'
    echo '    fi'
    echo '  else'
    echo '    if [ -f "$RC_DIR/install/dependency-checks.sh" ]; then'
    echo '      # shellcheck source=/dev/null'
    echo '      . "$RC_DIR/install/dependency-checks.sh"'
    echo '      _knack_activate_node 2>/dev/null || true'
    echo '    fi'
    echo '    if ! command -v node >/dev/null 2>&1; then'
    echo '      echo "knack: node not found in PATH (run: knack update)" >&2'
    echo '      return 1'
    echo '    fi'
    echo '    node "$RC_DIR/js/cli-middleware.js" "$@"'
    echo '  fi'
    echo "}"
    echo "# ----------"
  } >>"$RC_FILE"
  echo "Injected knack() into ~/$RC_NAME."
fi

if [ "${KNACK_SKIP_ONBOARD:-}" = "1" ]; then
  echo ""
  echo "Skipping onboard (KNACK_SKIP_ONBOARD=1). Run: knack onboard"
  echo "Install complete: $INSTALL_DIR"
  exit 0
fi

if [ -f "$INSTALL_DIR/.env" ]; then
  echo ""
  echo ".env already exists — skipping onboard. Run: knack onboard to re-link GitHub."
  exit 0
fi

echo ""
echo "Starting GitHub device onboarding…"
if node "$INSTALL_DIR/js/cli-middleware.js" onboard; then
  echo ""
  echo "Install complete. Run: source ~/$RC_NAME  then  knack --help"
else
  echo "Onboard failed. Fix OAuth env vars and run: knack onboard" >&2
  exit 1
fi