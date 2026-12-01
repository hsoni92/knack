#!/bin/bash
# Knack shell plugin example
# =============================
# Drop any *.sh file in shell/custom/ to extend Knack interactively.
# Files are sourced in alphabetical order after utils.sh and default.sh.
# Copy this file as a starting point for your own modules.

function knack-plugin-demo() {
  _echo_blue "Plugin loaded from ${RC_DIR}/shell/custom/plugin.sh"
}
#END
