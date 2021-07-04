#!/bin/sh

sudo apt-get install curl -y
wget -O- https://raw.githubusercontent.com/nvm-sh/nvm/v0.34.0/install.sh --no-check-certificate | bash
source ~/.bashrc
nvm install 12.18.4
# nvm install 12.18.4