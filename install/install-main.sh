#!/usr/bin/env bash
# Legacy entrypoint — use bootstrap.sh via curl instead.
exec bash "$(dirname "$0")/bootstrap.sh" "$@"