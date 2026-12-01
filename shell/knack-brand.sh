#!/usr/bin/env bash
# Load Knack CLI brand ANSI colors from js/theme/knack-brand.js (via node).

_knack_load_brand_colors() {
  if [[ -n "${_knack_brand_loaded:-}" ]]; then
    return 0
  fi
  _knack_brand_loaded=1
  _knack_brand_reset=""
  _knack_brand_dim=""
  _knack_brand_accent=""
  _knack_brand_text=""
  if [[ -z "${NO_COLOR:-}" ]] && command -v node >/dev/null 2>&1; then
    # shellcheck disable=SC1090
    eval "$(node "${RC_DIR}/js/tools/knack-brand-shell.js" 2>/dev/null)" || true
  fi
}
