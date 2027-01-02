#!/bin/bash
# Include this custom source in ~/.bashrc or ~/.zshrc (MAC OS)
# ====================================
#
# Knack CLI
# Author: Himanshu Soni
# ----------
# RC_DIR="$HOME/.knack"
# Sourcing from: $RC_DIR
# function knack() {
#  export RC_DIR="${RC_DIR:-$HOME/.knack}"
#  if [ $# -eq 0 ]; then
#    if [ -f "$RC_DIR/shell/loader.sh" ]; then
#      source "$RC_DIR/shell/loader.sh"
#    fi
#  else
#    [ -f "$RC_DIR/install/dependency-checks.sh" ] && . "$RC_DIR/install/dependency-checks.sh" && _knack_activate_node 2>/dev/null || true
#    command -v node >/dev/null 2>&1 || { echo "knack: node not found" >&2; return 1; }
#    node "$RC_DIR/js/cli-middleware.js" "$@"
#  fi
# }
# ----------

if [ "$IS_CBASH_SOURCED" = true ]; then
  return 0 2>/dev/null || return
fi

IS_CBASH_SOURCED=false

# Set Array indexing from 0 for (Mac OS) zsh
{ setopt KSH_ARRAYS || : ; } 2> /dev/null

# Source for fetching constants
source $RC_DIR/shell/constants.sh

if [ -f "$RC_DIR/install/dependency-checks.sh" ]; then
  # shellcheck source=/dev/null
  . "$RC_DIR/install/dependency-checks.sh"
  _knack_activate_node 2>/dev/null || _knack_ensure_node 2>/dev/null || true
fi

if [ ! -f "$CONFIG_ENV" ]; then
  if command -v node &>/dev/null; then
    node_version=$(node -v)
    printf "\n\n"
    echo -e "${BOLD}[+]${NC} Setting up new user"
    echo "Node.js is installed. Version: $node_version"
    printf "\n\n"
    # shellcheck source=/dev/null
    . "$RC_DIR/install/pnpm-ensure.sh"
    _knack_pnpm_install "$RC_DIR/js"
    if command -v uv &>/dev/null; then
      (cd $RC_DIR/py && uv sync)
    fi
    echo "Knack is not onboarded yet. Run:"
    echo "  export KNACK_OAUTH_CLIENT_ID=… KNACK_OAUTH_CLIENT_SECRET=…"
    echo "  knack onboard"
    return 1 2>/dev/null
  else
    echo "Node.js ${REQUIRED_NODE_MAJOR:-24}+ is not available. Run: knack update  (or source install/dependency-checks.sh && ensure_system_dependencies)"
  fi
fi

# Default  functions always load
source $RC_DIR/shell/utils.sh
source $RC_DIR/shell/default.sh


# Source custom plugins (workspace.sh is sourced last so workspace()/worker() cd shortcuts win)
if [ -d "$RC_DIR/shell/custom" ]; then
  for script in "$RC_DIR/shell/custom"/*.sh; do
    if [ -f "$script" ] && [ "$(basename "$script")" != "workspace.sh" ]; then
      source "$script"
    fi
  done
fi

if [ -f "$RC_DIR/shell/custom/workspace.sh" ]; then
  unset -f workspace worker 2>/dev/null || true
  source "$RC_DIR/shell/custom/workspace.sh"
fi

if [[ $- == *i* ]] && [ -f "$RC_DIR/shell/completions/workspace.sh" ]; then
  source "$RC_DIR/shell/completions/workspace.sh"
fi

# Shell Markers
# ------------------------------

# Indicator to check if Knack shell is sourced
IS_CBASH_SOURCED=true

# Indicate Knack is sourced
if [ "$IS_CBASH_SOURCED" = true ]
then
  if [ "$IS_MAC_OS" = true ]
  then
    export PROMPT="%n@%m %1d %F{cyan}$SHELL_NAME%f %# "
  else
    # Non-printing color codes must be wrapped for readline cursor math.
    export PS1="\[$GREEN\]\u@\h\[$NC\]:\W \[$BLUE\]$SHELL_NAME\[$NC\]\$ "
  fi
fi