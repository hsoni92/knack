#!/bin/bash -i

IS_MAC_OS=false
if [[ $OSTYPE == 'darwin'* ]]; then
  IS_MAC_OS=true
fi

# List of commands to check
# Note: do not list plain `task` here — on Homebrew that formula is Taskwarrior,
# not taskfile.dev. go-task is installed via _knack_ensure_task only.
COMMON_CMDS=("speedtest-cli" "curl" "git" "jq" "node" "pnpm" "uv")
MAC_CMDS=("sshpass" "gtimeout" "speedtest-cli" "curl" "git" "rsync" "lftp" "jq")
NPM_CMDS=() # Nothing for now
REQUIRED_NODE_MAJOR=24

_knack_node_major() {
  if ! command -v node &>/dev/null; then
    return 1
  fi
  node -v 2>/dev/null | sed -n 's/^v\([0-9]*\).*/\1/p'
}

_knack_load_nvm() {
  if [ -n "${NVM_DIR:-}" ] && [ -s "${NVM_DIR}/nvm.sh" ]; then
    # shellcheck disable=SC1090
    . "${NVM_DIR}/nvm.sh"
    return 0
  fi
  for _nvm_dir in "$HOME/.config/nvm" "$HOME/.nvm"; do
    if [ -s "${_nvm_dir}/nvm.sh" ]; then
      export NVM_DIR="$_nvm_dir"
      # shellcheck disable=SC1090
      . "${NVM_DIR}/nvm.sh"
      return 0
    fi
  done
  return 1
}

# Install nvm when missing (Node 24+ is installed/managed via nvm afterward).
_knack_ensure_nvm() {
  if _knack_load_nvm; then
    return 0
  fi
  if ! command -v curl &>/dev/null; then
    return 1
  fi
  echo "Installing nvm (https://github.com/nvm-sh/nvm)..."
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  bash -c "$(curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh)"
  _knack_load_nvm
}

# nvm treats `prefix` / `globalconfig` in ~/.npmrc as fatal; strip them before install/use.
_knack_sanitize_npmrc_for_nvm() {
  local npmrc="${HOME}/.npmrc"
  [ -f "$npmrc" ] || return 0
  grep -qE '^(prefix|globalconfig) *=' "$npmrc" 2>/dev/null || return 0
  local tmp
  tmp="$(mktemp)"
  if grep -vE '^(prefix|globalconfig) *=' "$npmrc" >"$tmp"; then
    mv "$tmp" "$npmrc"
    echo "knack: removed npm prefix/globalconfig from ~/.npmrc (needed for nvm-managed Node)." >&2
  else
    rm -f "$tmp"
  fi
}

_knack_nvm_prepare() {
  _knack_load_nvm || return 1
  _knack_sanitize_npmrc_for_nvm
}

# nvm use with --delete-prefix so any remaining npmrc prefix/globalconfig does not block activation.
_knack_nvm_use() {
  nvm use --delete-prefix --silent "$@" 2>/dev/null
}

# Prefer nvm-managed Node ${REQUIRED_NODE_MAJOR} on PATH (install/update checks + knack shell).
_knack_activate_node() {
  if ! _knack_nvm_prepare; then
    return 1
  fi
  if _knack_nvm_use "$REQUIRED_NODE_MAJOR"; then
    return 0
  fi
  if _knack_nvm_use default; then
    local major
    major=$(_knack_node_major)
    [[ -n "$major" && "$major" -ge "$REQUIRED_NODE_MAJOR" ]]
    return $?
  fi
  return 1
}

_knack_ensure_node() {
  local major
  major=$(_knack_node_major)
  if [[ -n "$major" && "$major" -ge "$REQUIRED_NODE_MAJOR" ]]; then
    _knack_activate_node || true
    return 0
  fi

  if _knack_ensure_nvm && _knack_sanitize_npmrc_for_nvm; then
    echo "Installing Node.js ${REQUIRED_NODE_MAJOR} via nvm..."
    nvm install "$REQUIRED_NODE_MAJOR" \
      && nvm alias default "$REQUIRED_NODE_MAJOR" \
      && _knack_nvm_use "$REQUIRED_NODE_MAJOR"
    return $?
  fi

  if [ "$IS_MAC_OS" = true ] && command -v brew &>/dev/null; then
    echo "Installing Node.js via Homebrew..."
    brew install node || brew upgrade node
    return $?
  fi

  if command -v apt-get &>/dev/null; then
    echo "Installing Node.js via apt..."
    local sudo_cmd=()
    if [ "$(id -u)" -ne 0 ] && command -v sudo &>/dev/null; then
      sudo_cmd=(sudo)
    fi
    "${sudo_cmd[@]}" apt-get update -qq
    "${sudo_cmd[@]}" apt-get install -y nodejs npm || return 1
    major=$(_knack_node_major)
    [[ -n "$major" && "$major" -ge "$REQUIRED_NODE_MAJOR" ]]
    return $?
  fi

  return 1
}

_knack_ensure_uv() {
  if command -v uv &>/dev/null; then
    return 0
  fi
  echo "Installing uv..."
  curl -LsSf https://astral.sh/uv/install.sh | sh
  export PATH="$HOME/.local/bin:$HOME/.cargo/bin:$PATH"
}

_knack_bootstrap_pnpm() {
  local script="${BASH_SOURCE[0]%/*}/pnpm-ensure.sh"
  if [ -f "$script" ]; then
    # shellcheck source=pnpm-ensure.sh
    . "$script"
    _knack_ensure_pnpm
    return $?
  fi
  command -v pnpm &>/dev/null
}

# True when $1 is the taskfile.dev Task CLI (not Taskwarrior).
_knack_is_taskfile_dev() {
  local bin="$1"
  [ -n "$bin" ] && [ -x "$bin" ] && [ -f "$bin" ] || return 1
  case "$bin" in
    */Cellar/task/*) return 1 ;;
  esac
  # go-task embeds module paths (older builds also had --taskfile); Taskwarrior does not.
  grep -a -q 'github.com/go-task/task' "$bin" 2>/dev/null ||
    grep -a -q -- '--taskfile' "$bin" 2>/dev/null
}

# Print path to a verified taskfile.dev binary, or fail.
_knack_find_taskfile_dev() {
  local c resolved
  local candidates=()
  [ -n "${KNACK_TASK_BIN:-}" ] && candidates+=("$KNACK_TASK_BIN")
  candidates+=(
    go-task
    "$HOME/.local/bin/go-task"
    /opt/homebrew/bin/go-task
    /usr/local/bin/go-task
    "$HOME/.local/bin/task"
    "$HOME/bin/task"
    task
  )
  for c in "${candidates[@]}"; do
    [ -n "$c" ] || continue
    if [ -x "$c" ]; then
      resolved="$c"
    else
      resolved="$(command -v "$c" 2>/dev/null)" || continue
    fi
    if _knack_is_taskfile_dev "$resolved"; then
      printf '%s\n' "$resolved"
      return 0
    fi
  done
  return 1
}

_knack_ensure_task() {
  local found
  if found="$(_knack_find_taskfile_dev)"; then
    export KNACK_TASK_BIN="${KNACK_TASK_BIN:-$found}"
    return 0
  fi
  echo "Installing taskfile.dev Task CLI (https://taskfile.dev)..."
  if [ "$IS_MAC_OS" = true ] && command -v brew &>/dev/null; then
    # Homebrew's `task` formula is Taskwarrior and conflicts with go-task.
    if brew list --formula task &>/dev/null; then
      echo "Removing Homebrew Taskwarrior (formula: task) so go-task can install..."
      brew uninstall task || brew unlink task || true
    fi
    brew install go-task || true
  fi
  if ! _knack_find_taskfile_dev >/dev/null; then
    sh -c "$(curl -fsSL https://taskfile.dev/install.sh)" -- -d
    export PATH="$HOME/.local/bin:$PATH"
  fi
  if found="$(_knack_find_taskfile_dev)"; then
    export KNACK_TASK_BIN="${KNACK_TASK_BIN:-$found}"
    return 0
  fi
  echo "warning: taskfile.dev Task CLI still not found after install attempt" >&2
  return 1
}

_knack_pkg_for_cmd() {
  case "$1" in
    gtimeout) echo "coreutils" ;;
    *) echo "$1" ;;
  esac
}

# Attempt to install missing system dependencies (Node 24+, uv, apt/brew packages).
ensure_system_dependencies() {
  local cmd pkgs=() major

  major=$(_knack_node_major)
  if [[ -z "$major" || "$major" -lt "$REQUIRED_NODE_MAJOR" ]]; then
    _knack_ensure_node || true
  fi

  if ! command -v uv &>/dev/null; then
    _knack_ensure_uv || true
  fi

  if ! command -v pnpm &>/dev/null; then
    _knack_bootstrap_pnpm || true
  fi

  if ! _knack_find_taskfile_dev >/dev/null; then
    _knack_ensure_task || true
  fi

  local cmds=( "${COMMON_CMDS[@]}" )
  if [ "$IS_MAC_OS" = true ]; then
    cmds+=( "${MAC_CMDS[@]}" )
  fi

  for cmd in "${cmds[@]}"; do
    [[ "$cmd" == "node" || "$cmd" == "pnpm" || "$cmd" == "uv" ]] && continue
    command -v "$cmd" &>/dev/null && continue
    pkgs+=("$(_knack_pkg_for_cmd "$cmd")")
  done

  if [ ${#pkgs[@]} -gt 0 ]; then
    if [ "$IS_MAC_OS" = true ] && command -v brew &>/dev/null; then
      echo "Installing via Homebrew: ${pkgs[*]}"
      brew install "${pkgs[@]}" || true
    elif command -v apt-get &>/dev/null; then
      local sudo_cmd=()
      if [ "$(id -u)" -ne 0 ] && command -v sudo &>/dev/null; then
        sudo_cmd=(sudo)
      fi
      if [ ${#sudo_cmd[@]} -gt 0 ] && ! sudo -n true 2>/dev/null; then
        echo "Skipping apt installs (sudo needs a password; not a TTY during knack update)." >&2
        echo "Install manually: sudo apt-get update && sudo apt-get install -y ${pkgs[*]}" >&2
        echo "Or for speedtest-cli only: uv tool install speedtest-cli" >&2
      else
        echo "Installing via apt: ${pkgs[*]}"
        DEBIAN_FRONTEND=noninteractive "${sudo_cmd[@]}" apt-get update -qq
        DEBIAN_FRONTEND=noninteractive "${sudo_cmd[@]}" apt-get install -y "${pkgs[@]}" || true
      fi
    fi
  fi

  export PATH="$HOME/.local/bin:$HOME/bin:${PATH:-}"
  _knack_activate_node || true
  hash -r 2>/dev/null || true
}

# Function to list missing dependencies
function check-dependencies() {
  _knack_activate_node || true
  local missing=()
  local cmds=( "${COMMON_CMDS[@]}" )

  if [ "$IS_MAC_OS" = true ]; then
    cmds+=( "${MAC_CMDS[@]}" )
  fi
  cmds+=( "${NPM_CMDS[@]}" )

  for cmd in "${cmds[@]}"; do
    [[ "$cmd" == "node" ]] && continue
    if ! command -v "$cmd" &> /dev/null; then
      missing+=("$cmd")
    fi
  done

  if ! _knack_find_taskfile_dev >/dev/null; then
    missing+=("taskfile.dev Task CLI (go-task)")
  fi

  if command -v node &> /dev/null; then
    NODE_MAJOR=$(node -v 2>/dev/null | sed -n 's/^v\([0-9]*\).*/\1/p')
    if [[ -z "$NODE_MAJOR" || "$NODE_MAJOR" -lt 24 ]]; then
      missing+=("Node.js (version 24+ required)")
    fi
  else
    missing+=("Node.js (version 24+ required)")
  fi

  if [ ${#missing[@]} -gt 0 ]; then
    echo "Missing dependencies:"
    for m in "${missing[@]}"; do
      echo "  - $m"
    done
  else
    echo "All dependencies are installed."
  fi
}

# Boolean function: returns 0 if all installed, 1 if any missing
function dependencies-missing() {
  _knack_activate_node || true
  local cmds=( "${COMMON_CMDS[@]}" )
  if [ "$IS_MAC_OS" = true ]; then
    cmds+=( "${MAC_CMDS[@]}" )
  fi
  cmds+=( "${NPM_CMDS[@]}" )

  for cmd in "${cmds[@]}"; do
    if ! command -v "$cmd" &> /dev/null; then
      return 1   # Missing dependency found
    fi
  done

  if ! _knack_find_taskfile_dev >/dev/null; then
    return 1
  fi

  if ! command -v node &> /dev/null; then
    return 1
  fi
  NODE_MAJOR=$(node -v 2>/dev/null | sed -n 's/^v\([0-9]*\).*/\1/p')
  if [[ -z "$NODE_MAJOR" || "$NODE_MAJOR" -lt 24 ]]; then
    return 1   # Node version too old
  fi

  return 0  # All installed
}

# Example usage
# check-dependencies
# if dependencies-missing; then
#   echo "All good"
# else
#   echo "Some dependencies are missing"
# fi
# (dependencies-missing exits 0 when satisfied, 1 when any tool is missing)
