import fs from 'fs-extra';
import path from 'path';
import os from 'os';
import { paths } from '../common.js';

const SHIM_DIR = () => path.join(os.homedir(), '.local', 'bin');

/** Absolute path of the `knack` PATH shim. */
export const getKnackShimPath = () => path.join(SHIM_DIR(), 'knack');

/**
 * Write a real `knack` executable onto PATH so non-interactive shells
 * (cron jobs) can call `knack <cmd>`.
 */
export async function ensureKnackShim({ quiet = false } = {}) {
  const binDir = SHIM_DIR();
  const shimPath = getKnackShimPath();
  await fs.ensureDir(binDir);
  const content = `#!/bin/bash
RC_DIR="\${RC_DIR:-${paths.base}}"
if [ -f "$RC_DIR/install/dependency-checks.sh" ]; then
  # shellcheck source=/dev/null
  . "$RC_DIR/install/dependency-checks.sh"
  _knack_activate_node 2>/dev/null || true
fi
exec node "$RC_DIR/js/cli-middleware.js" "$@"
`;
  await fs.writeFile(shimPath, content, { mode: 0o755 });
  const pathEntries = (process.env.PATH || '').split(path.delimiter).map((entry) => path.resolve(entry));
  const onPath = pathEntries.includes(path.resolve(binDir));
  const result = {
    shimPath,
    onPath,
    hint: onPath ? null : `Add ${binDir} to your PATH so scheduled jobs can resolve "knack"`,
  };
  if (!quiet && !onPath) {
    console.log(result.hint);
  }
  return result;
}