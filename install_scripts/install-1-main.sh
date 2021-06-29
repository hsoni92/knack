#!/bin/bash -i
rm -rf custom-bash
TOKEN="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"
git clone https://${TOKEN}:x-oauth-basic@github.com/hsoni92/custom-bash.git
rm -rf $HOME/custom-bash
mv custom-bash $HOME/

sudo apt-get install python -y
sudo apt-get install xterm -y
sudo apt-get install subl -y
sudo apt-get install xclip -y
sudo apt-get install pip -y
sudo apt-get install snap -y
sudo apt-get install jg -y
sudo apt-get install meld -y
pip install tabulate

source $HOME/.bashrc

echo "
I. Include(Copy) this custom source in ~/.bashrc
==========================================

 
# Custom bahrc functions lib
# Author: Himanshu Soni
# ----------
RC_DIR="\$HOME/custom-bash"
# Sourcing from: \$RC_DIR
if [ -f \$RC_DIR/.custom_bashrc_loader ]; then
  . \$RC_DIR/.custom_bashrc_loader
fi
# ----------


II. Source the bashrc after changes
===================================
Run: source ~/.bashrc
"