#!/usr/bin/env bash
# macOS 360° health report + safe cleanup (approval required unless --yes).
#
# Uses Homebrew tools when installed; falls back to built-ins otherwise.
#   mac-housekeeping.sh              analyze only (default)
#   mac-housekeeping.sh --apply      analyze, then offer safe cleanups
#   mac-housekeeping.sh --apply -y   same, no prompt
#   mac-housekeeping.sh --install-tools   brew install recommended CLIs
#   mac-housekeeping.sh --deep       slower scans (dust/czkawka big files)
#
# Safe cleanup never touches: Cursor state DB, OrbStack/VM disks, project trees,
# or Claude rootfs.img (only redundant .zst if present).

set -u

APPLY=0
ASSUME_YES=0
DEEP=0
INSTALL_TOOLS=0
ME=$(id -un)
HOME_DIR="${HOME:-/Users/$ME}"

BREW_FORMULA=(ncdu duf dust procs btop czkawka)

usage() {
  cat <<EOF
Usage: $(basename "$0") [options]

  (default)            disk, memory, load, top processes, cache footprint
  --apply              run safe cleanups after analysis (dry-run plan first)
  -y, --yes            skip confirmation (use with --apply)
  --deep               extra scans: dust, czkawka big files (can take minutes)
  --install-tools      brew install missing helper CLIs (with prompt unless -y)
  -h, --help           this message

Recommended (free): brew install ncdu duf dust procs btop czkawka

Cleanup categories (only with --apply): brew, npm, yarn, pnpm, pip caches;
  dev tool caches (Playwright, Cypress, trivy); stale Downloads *.zip >30d;
  truncate huge MySQL query.log under ~/ticket; Claude rootfs.img.zst duplicate;
  Chrome OptGuideOnDeviceModel; Docker/OrbStack image prune (optional prompt).
EOF
}

die() {
  printf 'error: %s\n' "$*" >&2
  exit 1
}

log() {
  printf '%s\n' "$*"
}

section() {
  log ""
  log "=== $* ==="
}

have() {
  command -v "$1" >/dev/null 2>&1
}

confirm() {
  local prompt="$1"
  if [ "$ASSUME_YES" -eq 1 ]; then
    return 0
  fi
  [ -t 0 ] || die "not a terminal; pass --yes"
  printf '%s [y/N] ' "$prompt"
  read -r ans
  case "$ans" in
    y|Y|yes|YES) return 0 ;;
    *) return 1 ;;
  esac
}

while [ $# -gt 0 ]; do
  case "$1" in
    --apply) APPLY=1 ;;
    -y|--yes) ASSUME_YES=1 ;;
    --deep) DEEP=1 ;;
    --install-tools) INSTALL_TOOLS=1 ;;
    -h|--help) usage; exit 0 ;;
    *) die "unknown argument: $1 (try --help)" ;;
  esac
  shift
done

[ "$(uname -s)" = "Darwin" ] || die "this command is for macOS"

install_missing_tools() {
  local missing=() f
  have brew || die "Homebrew required for --install-tools"
  for f in "${BREW_FORMULA[@]}"; do
    if ! brew list --formula "$f" >/dev/null 2>&1; then
      missing+=("$f")
    fi
  done
  if [ "${#missing[@]}" -eq 0 ]; then
    log "All recommended tools already installed."
    return 0
  fi
  log "Missing: ${missing[*]}"
  confirm "brew install ${missing[*]}?" || { log "Skipped tool install."; return 0; }
  brew install "${missing[@]}"
}

report_tools() {
  section "CLI helpers"
  local f
  for f in "${BREW_FORMULA[@]}"; do
    if [ "$f" = czkawka ] && have czkawka_cli; then
      log "  ok  czkawka (czkawka_cli)"
    elif have "$f"; then
      log "  ok  $f"
    else
      log "  --  $f (not installed; brew install $f)"
    fi
  done
  have brew && log "  ok  brew" || log "  --  brew"
  have docker && log "  ok  docker" || log "  --  docker"
}

analyze_disk() {
  section "Disk"
  if have duf; then
    duf
  else
    df -h / /System/Volumes/Data 2>/dev/null || df -h /
  fi
  if have dust && [ "$DEEP" -eq 1 ]; then
    section "dust (top under home, depth 2)"
    dust -d 2 -r -n 25 "$HOME_DIR" 2>/dev/null || dust -n 25 "$HOME_DIR" 2>/dev/null || true
  fi
}

analyze_memory() {
  section "Memory & load"
  uptime
  sysctl vm.swapusage 2>/dev/null || true
  if have memory_pressure; then
    memory_pressure 2>/dev/null | head -12
  else
    vm_stat 2>/dev/null | head -12
  fi
}

analyze_processes() {
  section "Top processes"
  if have procs; then
    procs --sortd cpu --limit 12 2>/dev/null || procs 2>/dev/null | head -15
    log ""
    procs --sortd mem --limit 12 2>/dev/null || true
  else
    ps -axo pid,user,%cpu,%mem,rss,etime,command \
      | awk 'NR==1 || $3+0>15' | head -15
    log ""
    ps -axo pid,user,%cpu,%mem,rss,etime,command \
      | sort -nrk5 | head -12
  fi
  section "Suspicious workers (full-home search / long du)"
  ps -axo pid,etime,%cpu,state,command 2>/dev/null \
    | awk '/\brg\b.*\// && $0 ~ /\/Users\// {print}' | head -5
  ps -axo pid,etime,%cpu,state,command 2>/dev/null \
    | awk '$5 ~ /^du / {print}' | head -5
}

analyze_caches() {
  section "Cache & support footprint"
  local p
  for p in \
    "$HOME_DIR/Library/Caches" \
    "$HOME_DIR/Library/Caches/Yarn" \
    "$HOME_DIR/.npm" \
    "$HOME_DIR/Library/pnpm" \
    "$HOME_DIR/Library/Application Support/Cursor" \
    "$HOME_DIR/Library/Group Containers/HUAQ24HBR6.dev.orbstack" \
    "$HOME_DIR/Library/Application Support/Google" \
    "$HOME_DIR/Library/Application Support/Claude"
  do
  if [ -e "$p" ]; then
    du -sh "$p" 2>/dev/null | awk -v P="$p" '{printf "  %-55s %s\n", P, $1}'
  fi
  done
}

analyze_snapshots() {
  section "Time Machine local snapshots"
  if have tmutil; then
    tmutil listlocalsnapshots / 2>/dev/null || log "  (none or unavailable)"
  fi
}

analyze_docker() {
  section "Docker / OrbStack"
  if have docker && docker info >/dev/null 2>&1; then
    docker system df 2>/dev/null || true
  else
    log "  docker not running or not installed"
  fi
}

analyze_deep() {
  [ "$DEEP" -eq 1 ] || return 0
  if have czkawka_cli; then
    section "czkawka — large files (top 20 under home, ≥500 MiB)"
    czkawka_cli big \
      -d "$HOME_DIR" \
      -x 524288000 \
      -l 20 2>/dev/null || log "  czkawka_cli big failed (try smaller tree)"
  elif have ncdu; then
    log "Install czkawka or run: ncdu \"$HOME_DIR/Library/Caches\""
  fi
}

# Cleanup plan: label|action shell fragment|estimated path for size
plan_label=()
plan_cmd=()
plan_hint=()

add_cleanup() {
  plan_label+=("$1")
  plan_cmd+=("$2")
  plan_hint+=("${3:-}")
}

build_cleanup_plan() {
  plan_label=()
  plan_cmd=()
  plan_hint=()

  if have brew; then
    add_cleanup "Homebrew cache" "brew cleanup -s --prune=all 2>/dev/null; rm -rf \"$HOME_DIR/Library/Caches/Homebrew\" 2>/dev/null" "brew cleanup"
  fi

  if have npm; then
    add_cleanup "npm cache" "npm cache clean --force 2>/dev/null; rm -rf \"$HOME_DIR/.npm/_cacache\" 2>/dev/null" "\"$HOME_DIR/.npm\""
  fi

  if have yarn; then
    add_cleanup "Yarn cache" "rm -rf \"$HOME_DIR/Library/Caches/Yarn\"" "\"$HOME_DIR/Library/Caches/Yarn\""
  fi

  if have pnpm; then
    add_cleanup "pnpm store" "pnpm store prune 2>/dev/null; rm -rf \"$HOME_DIR/Library/Caches/pnpm\" 2>/dev/null" "pnpm"
  fi

  if have pip3 || have pip; then
    local pipbin=pip3
    have pip3 || pipbin=pip
    add_cleanup "pip cache" "$pipbin cache purge 2>/dev/null; rm -rf \"$HOME_DIR/Library/Caches/pip\" 2>/dev/null" "pip"
  fi

  add_cleanup "Dev tool caches" \
    "rm -rf \"$HOME_DIR/Library/Caches/ms-playwright\" \"$HOME_DIR/Library/Caches/Cypress\" \"$HOME_DIR/Library/Caches/trivy\" \"$HOME_DIR/Library/Caches/node-gyp\" \"$HOME_DIR/Library/Caches/typescript\" \"$HOME_DIR/Library/Caches/loom-updater\" 2>/dev/null" \
    "Playwright/Cypress/trivy/..."

  add_cleanup "Chrome disk cache" \
    "rm -rf \"$HOME_DIR/Library/Caches/Google/Chrome\" 2>/dev/null" \
    "Google/Chrome cache"

  add_cleanup "Chrome on-device model" \
    "rm -rf \"$HOME_DIR/Library/Application Support/Google/Chrome/OptGuideOnDeviceModel\" 2>/dev/null" \
    "OptGuideOnDeviceModel"

  add_cleanup "Claude VM duplicate" \
    "rm -f \"$HOME_DIR/Library/Application Support/Claude/vm_bundles/claudevm.bundle/rootfs.img.zst\" 2>/dev/null" \
    "rootfs.img.zst only"

  add_cleanup "Stale Downloads zips (>30d)" \
    "find \"$HOME_DIR/Downloads\" -maxdepth 1 -name '*.zip' -mtime +30 -delete 2>/dev/null" \
    "~/Downloads/*.zip"

  add_cleanup "MySQL query.log (truncate)" \
    "find \"$HOME_DIR/ticket\" -path '*/database/mysql/log/query.log' -size +100M -exec sh -c 'for f; do : >\"\$f\"; done' _ {} + 2>/dev/null" \
    "~/ticket/**/query.log"

  if have docker && docker info >/dev/null 2>&1; then
    add_cleanup "Docker unused data" "docker system prune -af --volumes 2>/dev/null" "docker system prune"
  fi
}

show_cleanup_plan() {
  local i sz hint
  section "Proposed safe cleanups"
  if [ "${#plan_label[@]}" -eq 0 ]; then
    log "  (nothing planned)"
    return
  fi
  for i in "${!plan_label[@]}"; do
    hint=${plan_hint[$i]}
    if [[ "$hint" = /* || "$hint" = ~* ]]; then
      eval "sz=\$(du -sh $hint 2>/dev/null | awk '{print \$1}')"
      log "  - ${plan_label[$i]}  (${sz:-?} — $hint)"
    else
      log "  - ${plan_label[$i]}  ($hint)"
    fi
  done
}

run_cleanup_interactive() {
  local i
  local ran=0
  for i in "${!plan_label[@]}"; do
    if [ "$ASSUME_YES" -eq 1 ]; then
      log "Running: ${plan_label[$i]}"
      eval "${plan_cmd[$i]}" && ran=$((ran + 1)) || log "  failed: ${plan_label[$i]}"
      continue
    fi
    if confirm "Run '${plan_label[$i]}'?"; then
      eval "${plan_cmd[$i]}" && ran=$((ran + 1)) || log "  failed: ${plan_label[$i]}"
    else
      log "  skipped: ${plan_label[$i]}"
    fi
  done
  log ""
  log "Completed $ran cleanup step(s)."
}

log "mac-housekeeping — user $ME"
[ "$APPLY" -eq 1 ] || log "Analysis mode (pass --apply for safe cleanups)."

[ "$INSTALL_TOOLS" -eq 1 ] && install_missing_tools

report_tools
analyze_disk
analyze_memory
analyze_processes
analyze_caches
analyze_snapshots
analyze_docker
analyze_deep

if [ "$APPLY" -ne 1 ]; then
  section "Next"
  log "  mac-housekeeping --apply       review and approve cleanups"
  log "  mac-housekeeping --deep        add dust / czkawka large-file scan"
  log "  mac-housekeeping --install-tools"
  exit 0
fi

build_cleanup_plan
show_cleanup_plan

if [ "${#plan_label[@]}" -eq 0 ]; then
  exit 0
fi

log ""
if [ "$ASSUME_YES" -eq 0 ]; then
  log "Each cleanup category will be confirmed separately."
  if ! confirm "Continue with interactive cleanup?"; then
    log "Cancelled."
    exit 0
  fi
else
  log "Running all categories (--yes)."
fi

section "Before"
df -h /System/Volumes/Data 2>/dev/null | tail -1 || df -h / | tail -1

run_cleanup_interactive

section "After"
df -h /System/Volumes/Data 2>/dev/null | tail -1 || df -h / | tail -1
