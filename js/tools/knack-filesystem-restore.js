#!/usr/bin/env node
/**
 * Restore filesystem from encrypted backup repo (used by knack-update).
 */
import prettyjson from 'prettyjson';
import { envJson } from '../common.js';
import { restore } from '../utils/backup-restore.js';

function backupEnvConfigured() {
  return Boolean(
    envJson.BACKUP_ENC_KEY &&
      envJson.BACKUP_TOKEN &&
      envJson.USERNAME &&
      envJson.BACKUP_REPO
  );
}

const quiet = process.argv.includes('--quiet');

if (!backupEnvConfigured()) {
  if (quiet) {
    console.log('skipped');
  } else {
    console.log('knack-update: filesystem restore skipped (backup env not configured).');
  }
  process.exit(0);
}

try {
  const result = await restore({ quiet });
  if (quiet) {
    const ok = Boolean(result?.success);
    console.log(ok ? 'restored' : 'failed');
    process.exit(ok ? 0 : 1);
  }
  console.log(prettyjson.render(result));
  process.exit(0);
} catch (err) {
  console.error(`knack-update: filesystem restore failed: ${err.message || err}`);
  process.exit(1);
}
