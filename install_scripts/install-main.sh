#!/bin/bash -i

# Dependencies
function install-dependencies() {
  declare -a commandsArray=(
    "curl"
    "git"
    "xterm"
    "subl"
    "xclip"
    "snap"
    "jq"
    "meld"
    "figlet"
  )
  COUNT=${#commandsArray[@]}
  for ((i=0; i<$COUNT; i++))
  do
    COMMAND=${commandsArray[i]}
    if ! command -v $COMMAND &> /dev/null
    then
      echo "$COMMAND was not found. Installing..."
      sudo apt-get install $COMMAND -y
    else
      echo "$COMMAND is already installed."
    fi
  done

  declare -a npmInstallArray=(
    "pm2"
  )
  COUNTNPM=${#npmInstallArray[@]}
  for ((i=0; i<$COUNTNPM; i++))
  do
    COMMAND=${npmInstallArray[i]}
    if ! command -v $COMMAND &> /dev/null
    then
      echo "$COMMAND node package not found. Installing..."
      npm install $COMMAND@latest -g
    else
      echo "$COMMAND node package is already installed."
    fi
  done

  # npm install pm2@latest -g
  # sudo apt-get update
  # sudo apt-get install curl -y
  # sudo apt-get install git -y
  # sudo apt-get install xterm -y
  # sudo apt-get install subl -y
  # sudo apt-get install xclip -y
  # sudo apt-get install snap -y
  # sudo apt-get install jq -y
  # sudo apt-get install meld -y
  # sudo apt-get install figlet -y
  # Todo: vscode install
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
  cp $HOME/custom-bash/local-config.sample.json $HOME/custom-bash/local-config.json
  rm -rf custom-bash-downloaded
  cd $MYPWD

  SOURCE_CONFIG="
 
# Custom bahrc functions lib
# Author: Himanshu Soni
# ----------
RC_DIR="\$HOME/custom-bash"
# Sourcing from: \$RC_DIR
if [ -f \$RC_DIR/.custom_bashrc_loader ]; then
  . \$RC_DIR/.custom_bashrc_loader
fi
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
I. Include(Copy) this custom source in ~/.bashrc
==========================================
Edit .bashrc using: sudo gedit ~/.bashrc

$SOURCE_CONFIG

II. Source the bashrc after changes
===================================
Run: source ~/.bashrc
"
  fi
  return
fi
