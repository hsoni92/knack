#!/bin/sh
wget -O- https://raw.githubusercontent.com/nvm-sh/nvm/v0.34.0/install.sh --no-check-certificate | bash
source ~/.bashrc

# Make sure curl is preset otherwise nvm ls-remote will fail
# nvm install 12.18.4