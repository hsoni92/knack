#!/bin/bash
# Workspace helpers — sourced last from loader.sh.
# `workspace <repo>` → main clone; `workspace <repo> <slug>` → worker clone.
# `worker <repo> <slug>` or `worker <slug>` (from inside a workspace tree) → worker clone.

function workspace() {
  case "$1" in
    ''|list|init|remove|status|path|worker|resolve-cwd)
      node "$RC_DIR/js/cli-middleware.js" workspace "$@"
      ;;
    *)
      if [[ $# -eq 2 ]]; then
        local workPath
        if workPath=$(node "$RC_DIR/js/cli-middleware.js" workspace worker path "$1" "$2" 2>/dev/null); then
          builtin cd -- "$workPath" || return
          return
        fi
      fi
      if [[ $# -eq 1 ]]; then
        local mainPath
        if ! mainPath=$(node "$RC_DIR/js/cli-middleware.js" workspace path "$1" 2>/dev/null); then
          node "$RC_DIR/js/cli-middleware.js" workspace path "$1" >&2
          return 1
        fi
        builtin cd -- "$mainPath" || return
        return
      fi
      node "$RC_DIR/js/cli-middleware.js" workspace "$@"
      ;;
  esac
}

function worker() {
  case "$1" in
    ''|list|add|remove|status|path|make)
      node "$RC_DIR/js/cli-middleware.js" workspace worker "$@"
      ;;
    *)
      if [[ $# -eq 2 ]]; then
        local workPath
        if ! workPath=$(node "$RC_DIR/js/cli-middleware.js" workspace worker path "$1" "$2" 2>/dev/null); then
          node "$RC_DIR/js/cli-middleware.js" workspace worker path "$1" "$2" >&2
          return 1
        fi
        builtin cd -- "$workPath" || return
        return
      fi
      if [[ $# -eq 1 ]]; then
        local ctx repo slug workPath
        if ! ctx=$(node "$RC_DIR/js/cli-middleware.js" workspace resolve-cwd 2>/dev/null); then
          echo "worker: not inside a workspace — use: worker <repo> <slug>" >&2
          return 1
        fi
        repo="${ctx%%$'\t'*}"
        slug="$1"
        if ! workPath=$(node "$RC_DIR/js/cli-middleware.js" workspace worker path "$repo" "$slug" 2>/dev/null); then
          node "$RC_DIR/js/cli-middleware.js" workspace worker path "$repo" "$slug" >&2
          return 1
        fi
        builtin cd -- "$workPath" || return
        return
      fi
      node "$RC_DIR/js/cli-middleware.js" workspace worker "$@"
      ;;
  esac
}
#END