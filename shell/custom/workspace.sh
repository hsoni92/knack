#!/bin/bash
# Workspace helpers — sourced last from loader.sh.
# `workspace <repo>` cd's into the main clone; `worker <repo> <slug>` cd's into a worktree.

function workspace() {
  case "$1" in
    ''|list|init|status|path|worker)
      node "$RC_DIR/js/cli-middleware.js" workspace "$@"
      ;;
    *)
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
      node "$RC_DIR/js/cli-middleware.js" workspace worker "$@"
      ;;
  esac
}
#END