#!/bin/sh -i

# Source for fetching constants
source ../config/config.sh
source ../.custom_bashrc_generic

echo "
Setting up NTNX Bash Dependencies
=================================

"
sudo apt-get install python -y
sudo apt-get install xterm -y
sudo apt-get install subl -y
sudo apt-get install xclip -y
sudo apt-get install pip -y
sudo apt-get install snap -y
sudo apt-get install jg -y
sudo apt-get install meld -y
pip install tabulate

declare -a arrNTNXPaths=(
  "$HOME$NUTANIX_TEMP_DIR"
  "$HOME$NUTANIX_COMMIT_DIR"
  "$HOME$NUTANIX_MAIN_WORKDIR"
  "$HOME$NUTANIX_REACT_WORKDIR"
  "$HOME$NUTANIX_MAIN_CLONEDIR"
  "$HOME$NUTANIX_REACT_CLONEDIR"
)

COUNT=${#arrNTNXPaths[@]}
for ((i=0; i<$COUNT; i++))
do
  if [[ ! -d "${arrNTNXPaths[i]}" ]]
  then
    mkdir -p ${arrNTNXPaths[i]}
  fi

  if [[ -d "${arrNTNXPaths[i]}" ]]
  then
    echo "NTNX Dir: ${arrNTNXPaths[i]} created successfully"
  else
    echo "NTNX Dir: ${arrNTNXPaths[i]} creation failed"
  fi
done

echo "

I. Copy below ssh key to your github:
====================================================== 
"
ssh-util-pub

echo "
II. Generate HTTPS password in gerrit > Settings
======================================================
We will need it in Step III 
"

echo "
III. Setup User Accounts locally for gerrit and github
===================================
1. Fix these empty values using: cbash
"
cat $CONFIG_JSON

echo "
2. Fix these using(If Incorrect):
git config --global user.name <github ntnx username>
git config --global user.email <github ntnx email>
"
git config --list | grep user.name
git config --list | grep user.email

echo "
IV. Finish all above configurations:
===================================
  Run:
  1. sbash
  2. ntnx-one-time-setup (If enabling ntnx bash from config)
"

echo "

"