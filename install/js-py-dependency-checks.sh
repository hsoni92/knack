#!/bin/sh
# Verify Node (js/) and Python (py/) project dependencies match lockfiles; install when out of sync.
# Expects RC_DIR (default: ~/.knack). Safe to source for functions or run with sh/bash.
#
# Public functions (POSIX-safe names): js_py_dependencies_missing, check_js_py_dependencies,
# ensure_js_py_dependencies

_JSPD_RC_DIR="${RC_DIR:-$HOME/.knack}"
_JSPD_JS_DIR="$_JSPD_RC_DIR/js"
_JSPD_PY_DIR="$_JSPD_RC_DIR/py"
_JSPD_INSTALL_DIR="$_JSPD_RC_DIR/install"

# shellcheck source=pnpm-ensure.sh
# When sourced (e.g. knack-update), $0 is the caller — always load from install/.
. "$_JSPD_INSTALL_DIR/pnpm-ensure.sh"

_jspd_js_deps_ok() {
  [ -f "$_JSPD_JS_DIR/package.json" ] || return 1
  [ -f "$_JSPD_JS_DIR/pnpm-lock.yaml" ] || return 1
  [ -d "$_JSPD_JS_DIR/node_modules" ] || return 1
  command -v pnpm >/dev/null 2>&1 || _knack_ensure_pnpm || return 1
  (cd "$_JSPD_JS_DIR" && pnpm install --frozen-lockfile --prefer-offline >/dev/null 2>&1)
}

_jspd_py_deps_ok() {
  command -v uv >/dev/null 2>&1 || return 0
  [ -f "$_JSPD_PY_DIR/pyproject.toml" ] || return 0
  _jspd_out=
  _jspd_out="$(cd "$_JSPD_PY_DIR" && uv sync --dry-run 2>&1)" || return 1
  printf '%s\n' "$_jspd_out" | grep -Fq "Would make no changes"
}

# Returns 0 if js + py project deps are satisfied; 1 if anything needs install/sync.
js_py_dependencies_missing() {
  if ! _jspd_js_deps_ok; then
    return 1
  fi
  if command -v uv >/dev/null 2>&1 && [ -f "$_JSPD_PY_DIR/pyproject.toml" ]; then
    if ! _jspd_py_deps_ok; then
      return 1
    fi
  fi
  return 0
}

check_js_py_dependencies() {
  if _jspd_js_deps_ok; then
    echo "JS (pnpm): all packages present."
  else
    echo "JS (pnpm): missing or invalid install under $_JSPD_JS_DIR (run pnpm install)."
  fi
  if ! command -v uv >/dev/null 2>&1; then
    echo "PY (uv): skipped (uv not on PATH)."
  elif [ ! -f "$_JSPD_PY_DIR/pyproject.toml" ]; then
    echo "PY (uv): skipped (no pyproject.toml)."
  elif _jspd_py_deps_ok; then
    echo "PY (uv): environment matches lockfile."
  else
    echo "PY (uv): environment out of sync (run uv sync in $_JSPD_PY_DIR)."
  fi
}

# Ensures js/node_modules and py/.venv match lockfiles. Runs pnpm install and/or uv sync as needed.
# Set JS_PY_DEPS_QUIET=1 to suppress informational messages (e.g. from knack-update).
ensure_js_py_dependencies() {
  _jspd_did=
  _jspd_quiet="${JS_PY_DEPS_QUIET:-}"

  if ! _jspd_js_deps_ok; then
    [ -n "$_jspd_quiet" ] || echo "Installing JS dependencies (pnpm install in $_JSPD_JS_DIR)..."
    _knack_pnpm_install "$_JSPD_JS_DIR" || return 1
    _jspd_did=1
  fi

  if command -v uv >/dev/null 2>&1 && [ -f "$_JSPD_PY_DIR/pyproject.toml" ]; then
    if ! _jspd_py_deps_ok; then
      [ -n "$_jspd_quiet" ] || echo "Syncing Python environment (uv sync in $_JSPD_PY_DIR)..."
      (cd "$_JSPD_PY_DIR" && uv sync) || return 1
      _jspd_did=1
    fi
  fi

  if [ -z "$_jspd_did" ] && [ -z "$_jspd_quiet" ]; then
    echo "JS and PY project dependencies are already up to date."
  fi
  return 0
}

# Run main body only when this file is executed (not when sourced). $0 is the script path when executed.
_jspd_base="${0##*/}"
if [ "$_jspd_base" = "js-py-dependency-checks.sh" ]; then
  ensure_js_py_dependencies
fi
