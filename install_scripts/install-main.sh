#!/bin/bash -i

IS_MAC_OS=false
RCFILENAME="bashrc"
if [[ $OSTYPE == 'darwin'* ]]
then
  IS_MAC_OS=true
  RCFILENAME="zshrc"
fi

# Dependencies
function install-dependencies() {
  { setopt KSH_ARRAYS || : ; } 2> /dev/null
  FLAG_NEEDS_INSTALL=false
  # apt-get install
  declare -a commandsArray=(
    "speedtest-cli"
    "sshfs"
    "curl"
    "git"
    "xterm"
    "xclip"
    "snap"
    "jq"
    "meld"
    "figlet"
    "gedit"
  )

  # Snap install
  declare -a snapInstallArray=(
    "sublime-text --classic"
  )
  declare -a snapWhichArray=(
    "subl"
  )

  # Brew install
  declare -a brewInstallArray=(
    "hudochenkov/sshpass/sshpass"
    "snap"
    "coreutils"
    "speedtest-cli"
    "sublime-text"
    "curl"
    "git"
    "rsync"
    "xterm"
    "lftp"
    "xclip"
    "jq"
    "meld"
    "figlet"
    "gedit"
  )
  declare -a brewWhichArray=(
    "sshpass"
    "snap"
    "gtimeout"
    "speedtest-cli"
    "subl"
    "curl"
    "git"
    "rsync"
    "xterm"
    "lftp"
    "xclip"
    "jq"
    "meld"
    "figlet"
    "gedit"
  )

  # NPM Install
  declare -a npmInstallArray=(
    "pm2"
  )

  NEEDS_INSTALL_COUNT=0
  allCommandsArray=( "${commandsArray[@]}" "${snapWhichArray[@]}" "${npmInstallArray[@]}" )
  ALL_CMD_COUNT=${#allCommandsArray[@]}
  for ((i=0; i<$ALL_CMD_COUNT; i++))
  do
    COMMAND=${allCommandsArray[i]}
    if ! command -v $COMMAND &> /dev/null
    then
      FLAG_NEEDS_INSTALL=true
      ((NEEDS_INSTALL_COUNT=NEEDS_INSTALL_COUNT+1))
    fi
  done
  if [ "$FLAG_NEEDS_INSTALL" = true ] ; then
    printf " \033[1;36mInstalling Dependencies\033[0m : $NEEDS_INSTALL_COUNT\n\n"
  fi

  # Linux Install apt-get
  if [ ! "$IS_MAC_OS" = true ]
    then
    COUNT=${#commandsArray[@]}
    for ((i=0; i<$COUNT; i++))
    do
      COMMAND=${commandsArray[i]}
      if ! command -v $COMMAND &> /dev/null
      then
        echo " $COMMAND was not found. Installing..."
        sudo apt-get install $COMMAND -y
      else
        if [ -z "$1" ]
        then
          echo " $COMMAND is already installed."
        fi
      fi
    done
  fi

  # If Mac OS install via homebrew otherwise use snap
  if [ "$IS_MAC_OS" = true ]
  then
    # Brew
    COUNTBREW=${#brewInstallArray[@]}
    for ((i=0; i<$COUNTBREW; i++))
    do
      COMMAND_WHICH=${brewWhichArray[i]}
      COMMAND=${brewInstallArray[i]}
      if ! command -v $COMMAND_WHICH &> /dev/null
      then
        echo " $COMMAND brew package not found. Installing..."
        brew install $COMMAND
      else
        if [ -z "$1" ]
        then
          echo " $COMMAND brew package is already installed."
        fi
      fi
    done
  else
    # Snap
    COUNTSNAP=${#snapInstallArray[@]}
    for ((i=0; i<$COUNTSNAP; i++))
    do
      COMMAND_WHICH=${snapWhichArray[i]}
      COMMAND=${snapInstallArray[i]}
      if ! command -v $COMMAND_WHICH &> /dev/null
      then
        echo " $COMMAND snap package not found. Installing..."
        sudo snap install $COMMAND
      else
        if [ -z "$1" ]
        then
          echo " $COMMAND snap package is already installed."
        fi
      fi
    done
  fi

  COUNTNPM=${#npmInstallArray[@]}
  for ((i=0; i<$COUNTNPM; i++))
  do
    COMMAND=${npmInstallArray[i]}
    if ! command -v $COMMAND &> /dev/null
    then
      echo " $COMMAND node package not found. Installing..."
      npm install $COMMAND@latest -g
    else
      if [ -z "$1" ]
      then
        echo " $COMMAND node package is already installed."
      fi
    fi
  done
}


# =================================================
# Direct run section -- not executed while sourcing
# =================================================
if [ "${BASH_SOURCE[0]}" -ef "$0" ]
then
  if [[ -d "$HOME/custom-bash" ]]
    then
    echo ""
    echo ""
    echo "An existing installation was already found at: $HOME/custom-bash"
    echo "Cleanup the existing installation first, using: rm -rf $HOME/custom-bash"
    echo ""
    echo ""
  fi
  sudo apt-get update
  install-dependencies
  
  MYPWD=$(pwd)
  rm -rf custom-bash-downloaded
  TOKEN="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"
  git clone https://${TOKEN}:x-oauth-basic@github.com/hsoni92/custom-bash.git custom-bash-downloaded/custom-bash
  rm -rf $HOME/custom-bash
  mv custom-bash-downloaded/custom-bash $HOME/
  rm -rf custom-bash-downloaded
  cd $MYPWD

  SOURCE_CONFIG="
 
# Custom bahrc functions lib
# Author: Himanshu Soni
# ----------
RC_DIR="\$HOME/custom-bash"
# Sourcing from: \$RC_DIR
function icarus() {
  if [ -f \$RC_DIR/.custom_bashrc_loader ]; then
    . \$RC_DIR/.custom_bashrc_loader
  fi
}
# ----------

"

  if [ -f ~/.bash_aliases ]; then
    echo $SOURCE_CONFIG > ~/.bash_aliases;
    . ~/.bashrc;
    if [ -f ~/.bash_aliases ]; then
      echo ""
      echo ""
      echo "Source Added to ~/.bash_aliases"
      echo ~/.bash_aliases
      echo "HShell Installation Complete"
      echo ""
      echo ""
    fi
    else
  echo "
I. Include(Copy) this custom source in ~/.$RCFILENAME
==========================================
Edit .$RCFILENAME using: sudo gedit ~/.$RCFILENAME

$SOURCE_CONFIG

II. Source the bashrc after changes
===================================
Run: source ~/.$RCFILENAME
"
  fi
  return
fi
