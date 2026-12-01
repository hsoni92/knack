#!/bin/bash
# Compatibility wrapper. Host cleanup lives in cleanup-host.sh.
exec "$(cd "$(dirname "$0")" && pwd)/cleanup-host.sh" "$@"
