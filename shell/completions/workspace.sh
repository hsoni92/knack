# Tab completion for workspace and worker shell shortcuts.

WORKSPACE_SUBCOMMANDS="list init remove status path worker resolve-cwd"
WORKER_SUBCOMMANDS="list add remove status path make"

_workspace_list_repos() {
  node "$RC_DIR/js/cli-middleware.js" workspace list --flat 2>/dev/null |
    awk 'NF && $1 !~ /^[Rr]epo/ && $1 !~ /^[-─|]+$/ { print $1 }'
}

_worker_list_slugs() {
  local repo="$1"
  [[ -z "$repo" ]] && return
  node "$RC_DIR/js/cli-middleware.js" workspace worker list "$repo" 2>/dev/null |
    awk 'NF && $1 !~ /^[Ss]lug/ && $1 !~ /^[-─|]+$/ { print $1 }'
}

if [ -n "$ZSH_VERSION" ]; then
  _workspace() {
    local -a subcmds repos
    subcmds=(${=WORKSPACE_SUBCOMMANDS})
    repos=("${(@f)$(_workspace_list_repos)}")
    _arguments \
      '1: :->cmd' \
      '2: :->arg' \
      '*: :->rest'
    case $state in
      cmd) _describe 'workspace' subcmds repos ;;
      arg)
        if [[ $words[2] == worker ]]; then
          _arguments '1:repo:($(_workspace_list_repos))'
        fi
        ;;
    esac
  }
  compdef _workspace workspace

  _worker() {
    local -a subcmds repos slugs
    subcmds=(${=WORKER_SUBCOMMANDS})
    repos=("${(@f)$(_workspace_list_repos)}")
    _arguments \
      '1: :->cmd' \
      '2:repo:($(_workspace_list_repos))' \
      '3:slug:($(_worker_list_slugs $words[2]))'
    case $state in
      cmd) _describe 'worker' subcmds ;;
    esac
  }
  compdef _worker worker
fi

if [ -n "$BASH_VERSION" ]; then
  _workspace_complete() {
  local cur="${COMP_WORDS[COMP_CWORD]}"
  local prev="${COMP_WORDS[COMP_CWORD-1]}"
  local repos
  repos=$(_workspace_list_repos | tr '\n' ' ')
  if [[ ${COMP_CWORD} -eq 1 ]]; then
    COMPREPLY=($(compgen -W "$WORKSPACE_SUBCOMMANDS $repos" -- "$cur"))
  elif [[ ${COMP_CWORD} -eq 2 && ${COMP_WORDS[1]} != worker && ${COMP_WORDS[1]} != list && ${COMP_WORDS[1]} != init && ${COMP_WORDS[1]} != remove && ${COMP_WORDS[1]} != status && ${COMP_WORDS[1]} != path && ${COMP_WORDS[1]} != resolve-cwd ]]; then
    local slugs
    slugs=$(_worker_list_slugs "${COMP_WORDS[1]}" | tr '\n' ' ')
    COMPREPLY=($(compgen -W "$slugs" -- "$cur"))
  elif [[ ${COMP_WORDS[1]} == worker && ${COMP_CWORD} -eq 2 ]]; then
    COMPREPLY=($(compgen -W "$repos" -- "$cur"))
  fi
  }
  complete -F _workspace_complete workspace

  _worker_complete() {
    local cur="${COMP_WORDS[COMP_CWORD]}"
    local prev="${COMP_WORDS[COMP_CWORD-1]}"
    local repos slugs
    repos=$(_workspace_list_repos | tr '\n' ' ')
    if [[ ${COMP_CWORD} -eq 1 ]]; then
      COMPREPLY=($(compgen -W "$WORKER_SUBCOMMANDS" -- "$cur"))
    elif [[ ${COMP_CWORD} -eq 2 ]]; then
      COMPREPLY=($(compgen -W "$repos" -- "$cur"))
    elif [[ ${COMP_CWORD} -eq 3 ]]; then
      slugs=$(_worker_list_slugs "$prev" | tr '\n' ' ')
      COMPREPLY=($(compgen -W "$slugs" -- "$cur"))
    fi
  }
  complete -F _worker_complete worker
fi