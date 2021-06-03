#!/bin/bash -i
rm -rf custom-bash
TOKEN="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"
git clone https://${TOKEN}:x-oauth-basic@github.com/hsoni92/custom-bash.git
rm -rf $HOME/custom-bash
mv custom-bash $HOME/
mv $HOME/custom-bash/file_storage/nvpn-config.json $HOME/custom-bash/nvpn_util/nvpn-config.json
mv $HOME/custom-bash/file_storage/config.sh $HOME/custom-bash/nvpn_util/config.sh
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