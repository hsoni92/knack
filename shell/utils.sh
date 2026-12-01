#!/bin/bash

# Bash dependencies:
# None

# ------------------------------
# Custom Functions start here:

# Helper

function psource() {
  if [ ! -d "./venv" ]; then
    python3 -m venv ./venv
    # NEW: install requirements if file exists
    if [ -f "requirements.txt" ]; then
      ./venv/bin/pip install -r requirements.txt
    fi
  fi

  source ./venv/bin/activate
}
#END

# Repo Python env (uv), same idea as js/node_modules + pnpm install
function pysource() {
  if ! command -v uv &>/dev/null; then
    echo "uv is not installed. See https://docs.astral.sh/uv/getting-started/installation/"
    return 1
  fi
  if [ ! -d "$RC_DIR/py/.venv" ]; then
    (cd "$RC_DIR/py" && uv sync)
  fi
  source "$RC_DIR/py/.venv/bin/activate"
}
#END

function wait_internet() {
  printf $YELLOW
  echo 'Waiting for Internet: 0s'
  start=0
  if [ "$IS_MAC_OS" = true ]
  then
    while ! gtimeout 0.2 ping -c 1 -n 8.8.8.8 &> /dev/null
    do
      start=$(($start+1))
      echo -e "\e[1A\e[KWaiting for Internet: $start""s elapsed"
      sleep 2
    done
    echo -e "\e[1A\e[KWaiting for Internet: $start""s Connected"
    printf "\n"
    printf $NC
  else
    while ! timeout 0.2 ping -c 1 -n 8.8.8.8 &> /dev/null
    do
      start=$(($start+1))
      echo -e "\e[1A\e[KWaiting for Internet: $start""s elapsed"
      sleep 2
    done
    echo -e "\e[1A\e[KWaiting for Internet: $start""s Connected"
    printf "\n"
    printf $NC
  fi
}
#END

function cleaner_desktop() {
  mkdir -p ~/Desktop/desktop_dump
  mkdir -p ~/Desktop/desktop_dump/images
  mkdir -p ~/Desktop/desktop_dump/other_files
  setopt no_nomatch
  mv ~/Desktop/*.png ~/Desktop/desktop_dump/images 2>/dev/null
  mv ~/Desktop/*.jpg ~/Desktop/desktop_dump/images 2>/dev/null
  mv ~/Desktop/*.jpeg ~/Desktop/desktop_dump/images 2>/dev/null
  mv ~/Desktop/*.* ~/Desktop/desktop_dump/other_files 2>/dev/null
  setopt nomatch
  DUMP_STAT=$(du -sh ~/Desktop/desktop_dump)
  SIZE="$(echo "$DUMP_STAT" | cut -f1)"
  LOCATION="$(echo "$DUMP_STAT" | cut -f2)"
  echo "Dump size: $SIZE"
  echo "Dump Location: $LOCATION"
  _echo_green "Desktop cleanup successful."
}

#END

function _path_exists() {
  if [[ -d "$1" ]]; then
    local retval=""
    false
    elif [[ -f "$1" ]]; then
    local retval=""
    false
    else
    printf "\n\n${RED}$2${NC}\n\n" >&2
    local retval="return"
  fi
  echo "$retval"
}
#END

function _path_doesnot_exists() {
  if [[ -d "$1" ]]; then
    printf "\n\n${RED}$2${NC}\n\n" >&2
    local retval="return"
    elif [[ -f "$1" ]]; then
    printf "\n\n${RED}$2${NC}\n\n" >&2
    local retval="return"
    else
    local retval=""
    false
  fi
  echo "$retval"
}
#END

function _echo_green() {
  echo -e "${GREEN}$1${NC}"
}
#END

function _echo_blue() {
  echo -e "${BLUE}$1${NC}"
}
#END

function _echo_yellow() {
  echo -e "${YELLOW}$1${NC}"
}
#END

function _echo_red() {
  echo -e "${RED}$1${NC}"
}
#END

function ebash() {
  code $RC_DIR
}
#END

function cpstat() {
  tar cf - "$1" | pv | (cd "$2";tar xf -)
}
#END

function gpa() {
  dt=$(date '+%d-%m-%Y-%H:%M:%S');
  git add .
  git commit -m "$USERNAME-$dt"
  git push
}
#END

function gpc() {
  git cherry-pick --continue
}
#END

function git-raise-pr() {
  git rev-parse --is-inside-work-tree &>/dev/null || {
    _echo_red "Not a git repository."
    return 1
  }

  local branch_name default_branch confirm remote

  git add . || return 1

  while [[ -z "${branch_name// }" ]]; do
    printf "Branch name: "
    read -r branch_name
    branch_name="${branch_name// /}"
    if [[ -z "$branch_name" ]]; then
      _echo_red "Branch name cannot be empty."
    elif git show-ref --verify --quiet "refs/heads/$branch_name"; then
      _echo_red "Branch already exists: $branch_name"
      branch_name=""
    fi
  done

  git checkout -b "$branch_name" || return 1

  if ! git diff --cached --quiet; then
    git commit -m "$branch_name" || return 1
  fi

  remote=$(git remote | head -1)
  remote=${remote:-origin}
  default_branch=$(git symbolic-ref "refs/remotes/${remote}/HEAD" 2>/dev/null | sed "s@^refs/remotes/${remote}/@@")
  default_branch=${default_branch:-main}

  git fetch "$remote" --quiet 2>/dev/null || true

  printf "\n${BLUE}Ready to push branch:${NC} %s\n" "$branch_name"
  printf "${BLUE}Remote:${NC} %s\n" "$remote"
  printf "\n${BLUE}Commits to push (vs ${remote}/${default_branch}):${NC}\n"
  git log --oneline "${remote}/${default_branch}..HEAD" 2>/dev/null || git log --oneline -10
  printf "\n${BLUE}Diff stat:${NC}\n"
  git diff --stat "${remote}/${default_branch}...HEAD" 2>/dev/null || git diff --stat HEAD~1..HEAD 2>/dev/null || true
  printf "\n${BLUE}Staged/working tree:${NC}\n"
  git status -sb

  printf "\nPush branch '%s' to %s? [y/N] " "$branch_name" "$remote"
  read -r confirm
  [[ "$confirm" =~ ^[Yy]$ ]] || {
    _echo_yellow "Push cancelled."
    return 1
  }

  git push --set-upstream "$remote" "$branch_name" || return 1
  _echo_green "Pushed ${remote}/${branch_name}"
}
#END

function git-duplicate-branch() {
  git rev-parse --is-inside-work-tree &>/dev/null || {
    _echo_red "Not a git repository."
    return 1
  }

  local branch_name remote

  branch_name="${1// /}"
  while [[ -z "${branch_name// }" ]]; do
    printf "Branch name: "
    read -r branch_name
    branch_name="${branch_name// /}"
    if [[ -z "$branch_name" ]]; then
      _echo_red "Branch name cannot be empty."
    elif git show-ref --verify --quiet "refs/heads/$branch_name"; then
      _echo_red "Branch already exists: $branch_name"
      branch_name=""
    fi
  done

  if git show-ref --verify --quiet "refs/heads/$branch_name"; then
    _echo_red "Branch already exists: $branch_name"
    return 1
  fi

  git checkout -b "$branch_name" || return 1

  remote=$(git remote | head -1)
  remote=${remote:-origin}

  git push --set-upstream "$remote" "$branch_name" || return 1
  _echo_green "Created and pushed ${remote}/${branch_name}"
}
#END

# Fetch from a remote, deleting stale remote-tracking refs that block updates (force-pushes,
# ref/file mismatches, duplicate branch casing on case-insensitive volumes, etc.).
_git_fetch_repair() {
  local remote="${1:-origin}"
  local max_rounds=20
  local round=0
  local remote_escaped="${remote//\//\\/}"

  while (( round < max_rounds )); do
    local out=""
    local fetch_status=0
    out=$(git fetch "$remote" --prune 2>&1) || fetch_status=$?
    if (( fetch_status == 0 )); then
      [[ -n "$out" ]] && printf '%s\n' "$out"
      return 0
    fi
    printf '%s\n' "$out" >&2

    local refs ref
    refs=$(
      printf '%s\n' "$out" | sed -n \
        -e "s/.*cannot lock ref '\\(refs\\/remotes\\/[^']*\\)'.*/\\1/p" \
        -e "s/.*-> \\(${remote_escaped}\\/[^[:space:]]*\\) (unable to update local ref).*/refs\\/remotes\\/\\1/p" \
      | sort -u
    )

    if [[ -z "${refs//[$'\n' ]}" ]]; then
      return "$fetch_status"
    fi

    local repaired=false
    while IFS= read -r ref; do
      [[ -z "$ref" ]] && continue
      if git update-ref -d "$ref" 2>/dev/null; then
        repaired=true
      fi
    done <<< "$refs"

    if [[ "$repaired" != true ]]; then
      return "$fetch_status"
    fi
    (( round++ ))
  done

  _echo_red "git fetch $remote failed after $max_rounds repair attempts"
  return 1
}
#END

function git-reset() {
  # Get Branch Name:
  branch_name=$(git symbolic-ref -q HEAD)
  branch_name=${branch_name##refs/heads/}
  branch_name=${branch_name:-HEAD}
  _git_fetch_repair origin || return 1
  git reset --hard "origin/$branch_name" || return 1
  # Delete other branches locally
  git branch | grep -v "$branch_name" | xargs git branch -D
}
#END

function git-resolve-theirs() {
  git checkout --theirs -- "$1"
  git add "$1"
}

function git-prune-deleted() {
  git fetch -p && for branch in $(git for-each-ref --format '%(refname) %(upstream:track)' refs/heads | awk '$2 == "[gone]" {sub("refs/heads/", "", $1); print $1}'); do git branch -D $branch; done
}
#END

function git-unstage() {
  git reset --soft HEAD^
  git restore --staged
}
#END

# checks for any files flagged w/ --skip-worktree alias
git-check() {
  git ls-files -v|grep '^S'
}

# add --skip-worktree flag to file
git-skip() {
  git update-index --skip-worktree "$@";  git status;
}

# remove --skip-worktree flag from file
git-unskip() {
  git update-index --no-skip-worktree "$@";  git status;
}

git-log() {
  git log --pretty=format:"%h %ad %s" --date=short
}

function scr-run() {
  uid=$(uuidgen)
  echo "Starting screen $uid"
  screen -dmS "$uid" "$@"
}
#END

function floc() {
  find $(pwd) -type f -not -path '*/\.*' | sort | grep $1
}
#END

function port-proc() {
  lsof -i -P | grep LISTEN | grep ":$1"
}

function rping() {
  fping -s -g $1 $2 -r 1
}
#END

function speed_test() {
  echo "Running speed test..."
  speed_output=$(speedtest-cli --json)
  download_speed=$(echo "$speed_output" | jq -r '.download / 1000000')
  echo "Download speed: $download_speed Mbps"
}

function port-kill() {
  portpid=$(sudo lsof -i :$1 | awk 'NR==2{print $2}')
  kill -9 $portpid
  echo "Closed Port: $1 with PID: $portpid"
}

# Docker Utils
# =================================

function docker-info() {
  docker info
  sudo lsof -U | grep docker
  docker system df
}
#END

function docker-login() {
  echo "Exit using: Ctrl+p, Ctrl+q"
  docker exec -it $1 bash
}
#END

function docker-exec() {
  docker exec -it $1 bash -i -c "$2"
}
#END

function docker-terminate() {
  docker ps -q --filter "label=com.docker.compose.project" | xargs docker stop
  docker ps -aq --filter "label=com.docker.compose.project" | xargs docker rm -f
}
# END

function docker-prune() {
  docker system df
  echo -n "Proceed with pruning unused Docker resources? (y/N): "
  read confirm
  if [[ "$confirm" =~ ^[Yy]$ ]]; then
    docker system prune -a --volumes
  else
    echo "Prune cancelled."
  fi
}
# END

function fs-atlas() {
  node $RC_DIR/js/cli-middleware.js fs-atlas tree $@
}
# END

function tunnel() {
  node $RC_DIR/js/cli-middleware.js tunnel $@
}
# END

# Hostmanager portforward: tear down ssh -L by PID and by local listen port.
hostmanager_pf_kill_tcp_listeners() {
  local port="$1"
  [[ "$port" =~ ^[0-9]+$ ]] || return 0
  if command -v fuser >/dev/null 2>&1; then
    fuser -k "${port}/tcp" >/dev/null 2>&1 || true
  elif command -v lsof >/dev/null 2>&1; then
    lsof -t -iTCP:"$port" -sTCP:LISTEN 2>/dev/null | xargs -r kill 2>/dev/null || true
  fi
}

hostmanager_pf_local_port_from_ssh_cmd() {
  local s="$1"
  [[ "$s" =~ -L[[:space:]]+([0-9]+): ]] || return 1
  printf '%s\n' "${BASH_REMATCH[1]}"
}

hostmanager_pf_teardown_tracked() {
  local state_file="$1"
  local pid_file="$2"
  local port pid
  port=
  pid=
  if [[ -f "$state_file" ]]; then
    port=$(grep -E '^PORT=' "$state_file" 2>/dev/null | head -1 | cut -d= -f2-)
    pid=$(grep -E '^PID=' "$state_file" 2>/dev/null | head -1 | cut -d= -f2-)
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      pkill -P "$pid" 2>/dev/null || true
      kill "$pid" 2>/dev/null || true
    fi
    [[ -n "$port" ]] && hostmanager_pf_kill_tcp_listeners "$port"
    rm -f "$state_file"
  fi
  if [[ -f "$pid_file" ]]; then
    pid=$(tr -d ' \n' <"$pid_file" 2>/dev/null)
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      pkill -P "$pid" 2>/dev/null || true
      kill "$pid" 2>/dev/null || true
    fi
    rm -f "$pid_file"
  fi
}

function hostmanager() {
  HM_SESSION_NAME="hostmanager_portforwarding"
  HM_RUNTIME_DIR="$RC_DIR/filesystem/runtime"
  HM_PID_FILE="$HM_RUNTIME_DIR/${HM_SESSION_NAME}.pid"
  HM_STATE_FILE="$HM_RUNTIME_DIR/${HM_SESSION_NAME}.state"
  HM_LOG_FILE="$HM_RUNTIME_DIR/${HM_SESSION_NAME}.log"
  local cmdlogin
  if [[ "$1" == "portforward-kill" ]]; then
    if [[ ! -f "$HM_STATE_FILE" ]] && [[ ! -f "$HM_PID_FILE" ]]; then
      echo "ℹ️ No tracked portforward process to stop."
      return
    fi
    local stopped_port
    stopped_port=$(grep -E '^PORT=' "$HM_STATE_FILE" 2>/dev/null | head -1 | cut -d= -f2-)
    hostmanager_pf_teardown_tracked "$HM_STATE_FILE" "$HM_PID_FILE"
    if [[ -n "$stopped_port" ]]; then
      echo "✅ Stopped portforward (local port ${stopped_port})."
    else
      echo "✅ Stopped portforward process."
    fi
    return
  fi
  if [[ "$1" == "login" || "$1" == "portforward" ]]; then
    local jscmd=$1
    shift
    cmdlogin=$(node "$RC_DIR/js/cli-middleware.js" host $jscmd "$@")
    if [[ ! "$cmdlogin" == ssh* ]] || [[ ! "$cmdlogin" == *"-i "* ]]; then
      return
    fi
    echo "Executing: $cmdlogin"
    if [[ "$jscmd" == "portforward" ]]; then
      mkdir -p "$HM_RUNTIME_DIR"

      hostmanager_pf_teardown_tracked "$HM_STATE_FILE" "$HM_PID_FILE"

      # Force SSH to fail early when forward setup fails and keep alive checks.
      if [[ "$cmdlogin" != *"ExitOnForwardFailure=yes"* ]]; then
        cmdlogin="${cmdlogin/ssh /ssh -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o ServerAliveCountMax=3 }"
      fi

      local pf_port
      pf_port=$(hostmanager_pf_local_port_from_ssh_cmd "$cmdlogin") || {
        echo "❌ Could not parse local port from -L in ssh command."
        return
      }

      # Ignore SIGHUP when the terminal goes away; stdin from /dev/null; exec ssh so $! is ssh.
      env HM_PF_CMD="$cmdlogin" bash -c 'trap "" HUP; eval "exec $HM_PF_CMD"' </dev/null >>"$HM_LOG_FILE" 2>&1 &
      local pf_pid=$!
      {
        echo "PORT=$pf_port"
        echo "PID=$pf_pid"
      } >"$HM_STATE_FILE"
      sleep 1

      if kill -0 "$pf_pid" 2>/dev/null; then
        echo "✅ Portforward is running in background (PID: $pf_pid, local port: $pf_port)."
        echo "Logs: $HM_LOG_FILE"
        echo "Stop: hostmanager portforward-kill"
      else
        echo "❌ Portforward exited during startup."
        echo "Check logs: $HM_LOG_FILE"
        rm -f "$HM_STATE_FILE"
      fi
    else
      eval "$cmdlogin"
    fi
    return
  fi
  if [[ "$1" == "send" ]]; then
    shift
    node "$RC_DIR/js/cli-middleware.js" host send "$@"
    return
  fi
  node "$RC_DIR/js/cli-middleware.js" host $@
}

function discord() {
  node $RC_DIR/js/cli-middleware.js discord $@
}
# END

function cleanup-host() {
  bash "$RC_DIR/shell/cleanup-host.sh" "$@"
}
# END

function cleanup-tmp() {
  cleanup-host "$@"
}
# END

function mac-housekeeping() {
  bash "$RC_DIR/shell/mac-housekeeping.sh" "$@"
}
# END

function gitmanager() {
  if [[ "$1" == "clone" ]]; then
    local cmdClone
    cmdClone=$(node "$RC_DIR/js/cli-middleware.js" git $@)
    echo "Executing: $cmdClone"
    eval "$cmdClone"
    return  # Skip the final node call
  fi

  node "$RC_DIR/js/cli-middleware.js" git $@
}
# END
