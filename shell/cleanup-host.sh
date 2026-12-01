#!/bin/bash
# Remove stale macOS installer extracts left in /private/tmp.
#
# Dry-run unless --apply.
#
#   cleanup-host.sh
#   cleanup-host.sh --apply
#   cleanup-host.sh --apply --yes

set -u

TMP_ROOT="/private/tmp"
MIN_AGE_HOURS=6
APPLY=0
ASSUME_YES=0
USE_SUDO=1

# Basenames only. Globs are matched against the directory name, not the path.
ALLOWLIST=(
  'com.microsoft.package.*'
  'PKInstallSandbox.*'
)

usage() {
  cat <<EOF
Usage: $(basename "$0") [--apply] [--yes] [--min-age HOURS] [--no-sudo]

  (default)          show what would be cleaned
  --apply            delete installer leftovers
  --yes              do not ask before changing anything
  --min-age N        installer dirs older than N hours (default: ${MIN_AGE_HOURS})
  --no-sudo          skip root-owned installer dirs

Installer allowlist:
$(printf '  %s\n' "${ALLOWLIST[@]}")
EOF
}

die() {
  printf 'error: %s\n' "$*" >&2
  exit 1
}

log() {
  printf '%s\n' "$*"
}

while [ $# -gt 0 ]; do
  case "$1" in
    --apply) APPLY=1 ;;
    --yes|-y) ASSUME_YES=1 ;;
    --no-sudo) USE_SUDO=0 ;;
    --min-age)
      shift
      [ $# -gt 0 ] || die "--min-age needs a number of hours"
      MIN_AGE_HOURS="$1"
      ;;
    -h|--help) usage; exit 0 ;;
    *) die "unknown argument: $1 (try --help)" ;;
  esac
  shift
done

case "$MIN_AGE_HOURS" in
  ''|*[!0-9]*) die "--min-age must be a whole number of hours" ;;
esac

[ "$(uname -s)" = "Darwin" ] || die "this cleanup is for macOS"
command -v lsof >/dev/null 2>&1 || die "lsof is required"

ME=$(id -un)
now=$(date +%s)
min_age_secs=$((MIN_AGE_HOURS * 3600))

plan_kind=()
plan_id=()
plan_detail=()

add_plan() {
  plan_kind+=("$1")
  plan_id+=("$2")
  plan_detail+=("$3")
}

matches_allowlist() {
  local name="$1" pattern
  for pattern in "${ALLOWLIST[@]}"; do
    # shellcheck disable=SC2254
    case "$name" in
      $pattern) return 0 ;;
    esac
  done
  return 1
}

# Jail the path to a direct child of /private/tmp. pwd -P resolves symlinks.
jailed_dir() {
  local path="$1" name resolved
  [ -d "$path" ] || return 1
  [ -L "$path" ] && return 1
  name=$(basename "$path")
  case "$name" in
    ''|.|..) return 1 ;;
    */*) return 1 ;;
  esac
  resolved=$(cd "$path" && pwd -P) || return 1
  [ "$resolved" = "${TMP_ROOT}/${name}" ] || return 1
  printf '%s\n' "$resolved"
}

human_size() {
  du -sh "$1" 2>/dev/null | awk '{print $1}'
}

dir_is_open() {
  lsof +D "$1" >/dev/null 2>&1
}

can_write() {
  [ -w "$1" ] && [ -w "$(dirname "$1")" ]
}

scan_tmp() {
  local pattern path name resolved age size owner
  log ""
  log "Installer leftovers in ${TMP_ROOT} (older than ${MIN_AGE_HOURS}h)"
  [ -d "$TMP_ROOT" ] || { log "skip  ${TMP_ROOT} is missing"; return; }

  shopt -s nullglob
  for pattern in "${ALLOWLIST[@]}"; do
    for path in "${TMP_ROOT}/"${pattern}; do
      name=$(basename "$path")
      matches_allowlist "$name" || { log "skip  ${name}  (not on allowlist)"; continue; }
      resolved=$(jailed_dir "$path") || {
        log "skip  ${name}  (symlink or path escapes ${TMP_ROOT})"
        continue
      }
      age=$(stat -f %m "$resolved") || { log "skip  ${name}  (could not read mtime)"; continue; }
      age=$((now - age))
      if [ "$age" -lt "$min_age_secs" ]; then
        log "skip  ${name}  (only $((age / 3600))h old)"
        continue
      fi
      if dir_is_open "$resolved"; then
        log "skip  ${name}  (in use)"
        continue
      fi
      size=$(human_size "$resolved")
      [ -n "$size" ] || size="?"
      if can_write "$resolved"; then
        owner="you"
      else
        owner="root"
      fi
      log "match ${name}  ${size}  ${owner}  age=$((age / 3600))h"
      add_plan tmp "$resolved" "${size} ${owner}"
    done
  done
  shopt -u nullglob
}

remove_tmp() {
  local i path
  local user_targets=() root_targets=() fail=0
  for i in "${!plan_kind[@]}"; do
    [ "${plan_kind[$i]}" = "tmp" ] || continue
    path=${plan_id[$i]}
    if can_write "$path"; then
      user_targets+=("$path")
    else
      root_targets+=("$path")
    fi
  done

  for path in "${user_targets[@]+"${user_targets[@]}"}"; do
    if rm -rf -- "$path"; then
      log "removed ${path}"
    else
      log "failed  ${path}"
      fail=1
    fi
  done

  if [ "${#root_targets[@]}" -gt 0 ]; then
    if [ "$USE_SUDO" -ne 1 ]; then
      for path in "${root_targets[@]}"; do
        log "skip  $(basename "$path")  (needs sudo)"
      done
      fail=1
    else
      log "Root-owned leftovers need sudo."
      if sudo rm -rf -- "${root_targets[@]}"; then
        for path in "${root_targets[@]}"; do
          if [ -e "$path" ]; then
            log "failed  ${path}"
            fail=1
          else
            log "removed ${path}"
          fi
        done
      else
        log "sudo rm failed"
        fail=1
      fi
    fi
  fi
  return "$fail"
}

log "Host cleanup for ${ME}"
[ "$APPLY" -eq 1 ] || log "Dry run. Pass --apply to change anything."

scan_tmp

if [ "${#plan_kind[@]}" -eq 0 ]; then
  log ""
  log "Nothing to clean."
  exit 0
fi

log ""
log "${#plan_kind[@]} item$([ "${#plan_kind[@]}" -eq 1 ] && echo '' || echo s) selected."

if [ "$APPLY" -ne 1 ]; then
  exit 0
fi

if [ "$ASSUME_YES" -ne 1 ]; then
  [ -t 0 ] || die "not a terminal; pass --yes with --apply"
  printf 'Apply this cleanup? [y/N] '
  read -r answer
  case "$answer" in
    y|Y|yes|YES) ;;
    *) log "Cancelled."; exit 0 ;;
  esac
fi

fail=0
remove_tmp || fail=1
exit "$fail"