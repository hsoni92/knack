#!/bin/bash
# Color codes for reference:
# Black        0;30     Dark Gray     1;30
# Red          0;31     Light Red     1;31
# Green        0;32     Light Green   1;32
# Brown/Orange 0;33     Yellow        1;33
# Blue         0;34     Light Blue    1;34
# Purple       0;35     Light Purple  1;35
# Cyan         0;36     Light Cyan    1;36
# Light Gray   0;37     White         1;37

# Usage Example:
# RED='\033[0;31m'
# NC='\033[0m' # No Color
# printf "I ${RED}love${NC} Stack Overflow\n"

RED='\033[0;91m' #RED Color
GREEN='\033[1;92m' #GREEN Color
YELLOW='\033[1;93m' #YELLOW Color
BLUE='\033[1;36m' #BLUE Color
NC='\033[0m' # No Color
BOLD='\033[1m' # Bold No Color

REDBG='\033[0;101m' #RED Color
GREENBG='\033[1;42m' #GREEN Color
YELLOWBG='\033[1;103m' #YELLOW Color
BLUEBG='\033[1;104m' #BLUE Color

IS_MAC_OS=false
RCFILENAME="bashrc"
OS_NAME="Linux"
if [[ $OSTYPE == 'darwin'* ]]
then
  IS_MAC_OS=true
  RCFILENAME="zshrc"
  OS_NAME="Mac OS"
fi

SHELL_NAME="I C A R U S"
CLI_NAME="ICARUS"

CONFIG_JSON="$HOME/custom-bash/local-config.json"

# Switches:
# =======================================================================
if command -v jq &>/dev/null; then
  if [ -f "$CONFIG_JSON" ]; then
    value=($(jq -r '.switches.load_artemis_bash' $CONFIG_JSON))
    LOAD_ARTEMIS_BASH=${value[@]}

    value=($(jq -r '.switches.load_ntnx_bash' $CONFIG_JSON))
    LOAD_NTNX_BASH=${value[@]}

    value=($(jq -r '.switches.load_generic_bash' $CONFIG_JSON))
    LOAD_GENERIC_BASH=${value[@]}

    value=($(jq -r '.switches.github_repo_prefix' $CONFIG_JSON))
    GITHUB_REPO_PREFIX=${value[@]}

    value=($(jq -r '.switches.load_devvm_bash' $CONFIG_JSON))
    LOAD_DEVVM_BASH=${value[@]}

    value=($(jq -r '.branch' $CONFIG_JSON))
    CURRENT_BRANCH=${value[@]}
  fi
fi

# Path Variables here:
# =======================================================================
NUTANIX_COMMIT_DIR="/nutanix/commitdir"
NUTANIX_TEMP_DIR="/nutanix/tempdir"

NUTANIX_REACT_WORKDIR="/nutanix/workdir-react"
NUTANIX_MAIN_WORKDIR="/nutanix/workdir-main"

NUTANIX_REACT_CLONEDIR="/nutanix/react-cloned"
NUTANIX_MAIN_CLONEDIR="/nutanix/main-cloned"

# Storage Paths
BACKUP_DIR="/code_backups"
PATCH_DIR="/saved_patches"
FILE_STORAGE="/file_storage"
CONFIG_DIR="/config"

# Repo Names
NUTANIX_BACKBONE_REPO_NAME="prismui"
NUTANIX_REACT_REPO_NAME="prism-ui-ntnx-react-ui-app"
 # - Path: clones of the repo
NUTANIX_CLONED_REACT_DIR="$NUTANIX_REACT_CLONEDIR/$NUTANIX_REACT_REPO_NAME"
NUTANIX_CLONED_MAIN_DIR="$NUTANIX_MAIN_CLONEDIR/$NUTANIX_BACKBONE_REPO_NAME"

# User Credentials
# =======================================================================

if command -v jq &>/dev/null; then
  if [ -f "$CONFIG_JSON" ]; then
    # Auth
    value=($(jq -r '.auth.username' $CONFIG_JSON))
    AUTH_USERNAME=${value[@]}

    value=($(jq -r '.auth.password' $CONFIG_JSON))
    AUTH_PASSWORD=${value[@]}

    # VPN
    value=($(jq -r '.nvpn.username' $CONFIG_JSON))
    VPN_USERNAME=${value[@]}

    value=($(jq -r '.nvpn.email' $CONFIG_JSON))
    VPN_EMAIL=${value[@]}

    value=($(jq -r '.nvpn.password' $CONFIG_JSON))
    VPN_PASSWORD=${value[@]}

    # Dev VM
    value=($(jq -r '.devvm.ip' $CONFIG_JSON))
    DEV_VM_IP=${value[@]}

    value=($(jq -r '.devvm.username' $CONFIG_JSON))
    DEV_VM_USER=${value[@]}

    value=($(jq -r '.devvm.password' $CONFIG_JSON))
    DEV_VM_PASSWORD=${value[@]}

    # Gerrit
    value=($(jq -r '.gerrit.password' $CONFIG_JSON))
    GERRIT_PASSWORD=${value[@]}
    GERRIT_URI_ENCODED_PASSWORD=$(echo -n "$GERRIT_PASSWORD" | jq -sRr @uri)

    value=($(jq -r '.gerrit.username' $CONFIG_JSON))
    GERRIT_USERNAME=${value[@]}
  fi
fi
