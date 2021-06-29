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

RED='\033[0;31m' #RED Color
GREEN='\033[1;32m' #GREEN Color
YELLOW='\033[1;33m' #YELLOW Color
BLUE='\033[1;34m' #BLUE Color
NC='\033[0m' # No Color

# Switches:
# =======================================================================
LOAD_NTNX_BASH=false
LOAD_GENERIC_BASH=true
GITHUB_REPO_PREFIX=false

# Path Variables here:
# =======================================================================
NUTANIX_COMMIT_DIR="/nutanix/commitdir"

NUTANIX_REACT_WORKDIR="/nutanix/workdir-react"
NUTANIX_MAIN_WORKDIR="/nutanix/workdir-main"

NUTANIX_REACT_CLONEDIR="/nutanix/react-cloned"
NUTANIX_MAIN_CLONEDIR="/nutanix/main-cloned"

# Repo Names
NUTANIX_BACKBONE_REPO_NAME="prismui"
NUTANIX_REACT_REPO_NAME="prism-ui-ntnx-react-ui-app"
 # - Path: clones of the repo
NUTANIX_CLONED_REACT_DIR="$NUTANIX_REACT_CLONEDIR/$NUTANIX_REACT_REPO_NAME"
NUTANIX_CLONED_MAIN_DIR="$NUTANIX_MAIN_CLONEDIR/$NUTANIX_BACKBONE_REPO_NAME"

# User Credentials
# =======================================================================
# Dev VM
DEV_VM_IP=""
DEV_VM_USER=""
# Gerrit
GERRIT_PASSWORD="($(jq -r '.gerrit.password' $HOME/custom-bash/local-config.json))""
GERRIT_USERNAME=""