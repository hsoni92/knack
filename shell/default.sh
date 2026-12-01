#!/bin/bash
# Include this custom source in ~/.bashrc or ~/.bashrc (MAC OS)
# ====================================
# Default functions required for pre installation and after
# ----------

# Bash dependencies:
# None

function _cpdir() {
  if [ "$IS_MAC_OS" = true ]
  then
    # cp -R "$@"
    rsync -ah --info=progress2 "$@"
  else
    cp -r "$@"
  fi
}
#END

function _shellname_figlet() {
  local logo_script="${RC_DIR}/js/tools/knack-logo.js"
  echo ""
  if command -v node >/dev/null 2>&1 && [ -f "$logo_script" ]; then
    node "$logo_script" 2>/dev/null && echo "" && return
  fi
  echo "Knack"
  echo ""
}

# Basic Functions

# Basic Functions
function source-rc() {
  if [ "$IS_MAC_OS" = true ]
  then
    source ~/.zshrc
  else
    source ~/.bashrc
  fi
}
