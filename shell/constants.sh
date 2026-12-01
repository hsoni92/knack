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

ICON_CHECK="\e[32m\u2713\e[0m"
ICON_CROSS="\e[31m\u2717\e[0m"

# Very important
RC_DIR="${RC_DIR:-$HOME/.knack}"

IS_MAC_OS=false
RCFILENAME="bashrc"
OS_NAME="Linux"
if [[ $OSTYPE == 'darwin'* ]]
then
  IS_MAC_OS=true
  RCFILENAME="zshrc"
  OS_NAME="Mac OS"
fi

SHELL_NAME="Knack"
CONFIG_ENV="${RC_DIR}/.env"

# Switches:
# =======================================================================
  if [ -f "$CONFIG_ENV" ]; then
    source "$CONFIG_ENV"
  fi

# Storage Paths
FILE_STORAGE="/filesystem"
