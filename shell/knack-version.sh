#!/usr/bin/env bash
# Knack install version banner (invoked from cli-middleware).

_KNACK_RC_DIR="${RC_DIR:-$HOME/.knack}"
source "$_KNACK_RC_DIR/shell/constants.sh"
export RC_DIR="$_KNACK_RC_DIR"
source "$RC_DIR/shell/default.sh"
# shellcheck disable=SC1090
source "$RC_DIR/shell/knack-brand.sh"

CURRENT_PWD=$(pwd)
cd "$RC_DIR"
_shellname_figlet
_knack_load_brand_colors
buildversion=$(git log --pretty=format:"%h" -1)
builddate=$(git log --pretty=format:"%ad" -1)
printf " ${_knack_brand_dim}Build Version:${_knack_brand_reset} ${_knack_brand_text}%s${_knack_brand_reset}\n" "$buildversion"
printf " ${_knack_brand_dim}Date:${_knack_brand_reset} ${_knack_brand_text}%s${_knack_brand_reset}\n\n\n\n" "$builddate"
cd "$CURRENT_PWD"
