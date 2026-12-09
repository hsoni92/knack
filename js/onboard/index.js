import crypto from 'crypto';
import fs from 'fs-extra';
import dotenv from 'dotenv';
import { paths, envJson, fonts, promptInput } from '../common.js';
import { knackLog } from '../ui/log.js';
import { loadOAuthConfig } from './oauth-config.js';
import { authorizeWithDeviceFlow } from './device-flow.js';
import {
  fetchAuthenticatedUser,
  ensureApplianceRepo,
  remoteBackupExists,
} from './github-api.js';
import { OAUTH_SCOPES } from './constants.js';
import { restore } from '../utils/backup-restore.js';

function generateBackupEncKey() {
  return crypto.randomBytes(32).toString('hex');
}

function applyEnvToProcess(envRecord) {
  for (const [key, value] of Object.entries(envRecord)) {
    if (value != null && value !== '') {
      process.env[key] = String(value);
    }
  }
  dotenv.config({ path: paths.env, override: true });
  for (const [key, value] of Object.entries(envRecord)) {
    if (key in envJson) {
      envJson[key] = value;
    }
  }
}

async function writeEnvFile(envRecord) {
  await fs.ensureDir(paths.base);
  const body = Object.entries(envRecord)
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
  await fs.writeFile(paths.env, `${body}\n`, { mode: 0o600 });
}

/**
 * @param {{ autoRestore?: boolean, quiet?: boolean }} [options]
 */
export async function runOnboard(options = {}) {
  const { autoRestore = true, quiet = false } = options;
  const oauth = await loadOAuthConfig();

  const log = (msg) => {
    if (!quiet) console.log(msg);
  };

  log(fonts.text('GitHub device login', 'CYAN'));
  const { accessToken } = await authorizeWithDeviceFlow(
    { ...oauth, scopes: OAUTH_SCOPES },
    (prompt) => {
      knackLog.card({
        tag: 'onboard',
        title: 'GitHub Device Authorization',
        badge: 'WAITING',
        tone: 'info',
        rows: [
          ['Open', prompt.verificationUri],
          ['Code', prompt.userCode],
          ['Status', 'Waiting for authorization…'],
        ],
      });
    }
  );

  log('Fetching GitHub profile…');
  const user = await fetchAuthenticatedUser(accessToken);

  log(`Ensuring private repo ${user.login}/knack-appliance…`);
  const repo = await ensureApplianceRepo(accessToken, user.login);

  const hasRemote = await remoteBackupExists(accessToken, user.login);

  let encKey = process.env.KNACK_BACKUP_ENC_KEY?.trim();
  if (hasRemote) {
    if (!encKey) {
      encKey = (
        await promptInput('Remote backup found. Paste BACKUP_ENC_KEY (from your password manager)')
      ).trim();
    }
    if (!encKey) {
      throw new Error('BACKUP_ENC_KEY is required when a remote backup already exists.');
    }
  } else {
    encKey = generateBackupEncKey();
  }

  const backupRepo = repo.cloneUrl.endsWith('.git') ? repo.cloneUrl : `${repo.cloneUrl}.git`;

  const envRecord = {
    USERNAME: user.login,
    CURRENT_BRANCH: repo.defaultBranch,
    BACKUP_REPO: backupRepo,
    BACKUP_ENC_KEY: encKey,
    BACKUP_GITHUB_EMAIL: user.email,
    BACKUP_TOKEN: accessToken,
  };

  await writeEnvFile(envRecord);
  applyEnvToProcess(envRecord);

  log(repo.created ? 'Created knack-appliance.' : 'Using existing knack-appliance.');
  if (!hasRemote) {
    console.log('');
    console.log(
      `${fonts.text('IMPORTANT:', 'YELLOW')} Save BACKUP_ENC_KEY in a password manager. ` +
        'You need the same key on every device.'
    );
    console.log(`  BACKUP_ENC_KEY=${encKey}`);
    console.log('');
  }

  if (!autoRestore) {
    return {
      success: true,
      user: user.login,
      repo: repo.htmlUrl,
      restore: 'skipped',
    };
  }

  if (!hasRemote) {
    log('No backup.enc on GitHub yet (first device). Skipping restore.');
    return {
      success: true,
      user: user.login,
      repo: repo.htmlUrl,
      restore: 'none',
    };
  }

  log('Restoring filesystem from backup.enc…');
  const restoreResult = await restore({ quiet: true });
  return {
    success: true,
    user: user.login,
    repo: repo.htmlUrl,
    restore: 'completed',
    targetDir: restoreResult.targetDir,
  };
}