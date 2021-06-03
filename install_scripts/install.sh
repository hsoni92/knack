#!/bin/sh
rm -rf custom-bash
git clone https://hsoni92:Jonathan%4013292@github.com/hsoni92/custom-bash.git
rm -rf /home/$USER/custom-bash
mv custom-bash /home/$USER/
source ~/.bashrc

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