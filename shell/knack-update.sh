#!/usr/bin/env bash
# Knack install update (invoked from cli-middleware). UI in js/tools/knack-update-run.js.

_KNACK_RC_DIR="${RC_DIR:-$HOME/.knack}"
export RC_DIR="$_KNACK_RC_DIR"
exec node "$RC_DIR/js/tools/knack-update-run.js"