#!/bin/sh
# Ensure pnpm is on PATH (corepack, global npm install, or official installer).
# Safe to source from POSIX sh/bash. Idempotent.

_knack_ensure_pnpm() {
  if command -v pnpm >/dev/null 2>&1; then
    return 0
  fi

  if command -v corepack >/dev/null 2>&1; then
    echo "Enabling pnpm via corepack…"
    corepack enable >/dev/null 2>&1 || true
    if command -v corepack >/dev/null 2>&1; then
      corepack prepare pnpm@10.28.2 --activate >/dev/null 2>&1 || true
    fi
    if command -v pnpm >/dev/null 2>&1; then
      return 0
    fi
  fi

  if command -v npm >/dev/null 2>&1; then
    echo "Installing pnpm globally via npm…"
    npm install -g pnpm@10 >/dev/null 2>&1 || npm install -g pnpm@10
    hash -r 2>/dev/null || true
    if command -v pnpm >/dev/null 2>&1; then
      return 0
    fi
  fi

  echo "Installing pnpm via get.pnpm.io…"
  export PNPM_HOME="${PNPM_HOME:-$HOME/.local/share/pnpm}"
  if ! curl -fsSL https://get.pnpm.io/install.sh | env PNPM_HOME="$PNPM_HOME" SHELL="$(command -v sh || echo sh)" sh -; then
    echo "knack: failed to install pnpm" >&2
    return 1
  fi
  export PATH="$PNPM_HOME:$PATH"
  command -v pnpm >/dev/null 2>&1
}

# Run pnpm install in js/ with project root at $1 (default: current JS dir parent not needed — pass js dir).
_knack_pnpm_install() {
  _kpi_dir="$1"
  _kpi_extra="${2:-}"
  _knack_ensure_pnpm || return 1
  if [ ! -t 1 ] || [ "${CI:-}" = "true" ]; then
    export CI=true
  fi
  # shellcheck disable=SC2086
  (cd "$_kpi_dir" && pnpm install --frozen-lockfile --prefer-offline $_kpi_extra) || \
    (cd "$_kpi_dir" && pnpm install $_kpi_extra)
}