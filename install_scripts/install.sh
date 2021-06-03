#!/bin/bash -i
rm -rf custom-bash
git clone https://hsoni92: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@github.com/hsoni92/custom-bash.git
rm -rf $HOME/custom-bash
mv custom-bash $HOME/
source $HOME/.bashrc

echo "
# Include this custom source in ~/.bashrc
# ====================================
# 
# 
# Custom bahrc functions by Himanshu Soni
# ----------
RC_DIR="\$HOME/custom-bash"
# Sourcing from: \$RC_DIR
if [ -f \$RC_DIR/.custom_bashrc_loader ]; then
  . \$RC_DIR/.custom_bashrc_loader
fi
# ----------
"