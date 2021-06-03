#!/bin/bash -i

# Source for fetching constants
source ../config/config.sh
source ../.custom_bashrc_generic

echo "
Setting up NTNX Bash Dependencies
=================================

"

declare -a arrNTNXPaths=(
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

I. Copy below ssh key to your github and gerrit SSH Keys:
====================================================== 
"
ssh-util-pub

echo "
II. Setup User Accounts locally for gerrit and github
===================================
1. Fix these using: cbash
"
cat ../config/config.sh | grep GERRIT_PASSWORD
cat ../config/config.sh | grep GERRIT_USERNAME
cat ../config/config.sh | grep DEV_VM_IP
cat ../config/config.sh | grep DEV_VM_USER
echo "
2. Fix these using(If Incorrect):
git config --global user.name <github ntnx username>
git config --global user.email <github ntnx email>
"
git config --list | grep user.name
git config --list | grep user.email

echo "
After adding SSH Key to github and gerrit,
III. Setup codebase with following steps:
===================================

1. cd $HOME$NUTANIX_MAIN_CLONEDIR
2. main-clone
3. cd $HOME$NUTANIX_REACT_CLONEDIR
4. rntnx-clone
"

echo "
IV. Create your first ticket using:
===================================
 ticket-create-linked-repo <ticket-id>
"

echo "

"