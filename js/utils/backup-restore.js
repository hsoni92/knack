import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { createReadStream, createWriteStream } from 'fs';
import { pipeline } from 'stream/promises';
import * as tar from 'tar';
import { paths, envJson } from '../common.js';
import GitUtility, { buildAuthRepoUrl, getBackupUsername } from '../github.js';
import { getEncryptionKey } from './encryption.js';
import {
  assertBackupRepositoryAccess,
  BackupAccessError,
} from '../onboard/github-api.js';

export { BackupAccessError };

const GIT_BACKUP_FAIL_HINT =
  'If git cannot authenticate, run `knack onboard` to refresh BACKUP_TOKEN in your environment.';

/** Map git / API errors to a short user-facing restore failure message. */
export function describeBackupRestoreError(err) {
  if (err instanceof BackupAccessError) {
    return err.message;
  }
  const raw = err?.message || String(err);
  if (/401|403|bad credentials|authentication failed|invalid username or password/i.test(raw)) {
    return 'GitHub backup token is invalid or expired. Run `knack onboard` to sign in again.';
  }
  if (/terminal prompts disabled|could not read Username/i.test(raw)) {
    return `GitHub rejected backup repository access. ${GIT_BACKUP_FAIL_HINT}`;
  }
  return raw;
}

export function backupRestoreErrorHints(err) {
  if (err instanceof BackupAccessError && err.reason === 'missing') {
    return ['Run `knack onboard` to create or link your private knack-appliance repository.'];
  }
  if (err instanceof BackupConflictError) {
    return [
      'Run `knack restore` to pull the newer backup first (replaces local filesystem state).',
      'Or run `knack filesystem backup --force` to overwrite the remote backup with this machine.',
    ];
  }
  return [
    'Run `knack onboard` to refresh your GitHub token (BACKUP_TOKEN).',
    'Source update steps before restore already completed; fix auth and run `knack restore` or `knack update` again.',
  ];
}

/**
 * Raised when the remote backup changed since this machine last synced, so a
 * backup would silently replace another machine's state.
 */
export class BackupConflictError extends Error {
  constructor(message, remote) {
    super(message);
    this.name = 'BackupConflictError';
    this.reason = 'conflict';
    this.remote = remote;
  }
}

/**
 * Per-machine record of the remote backup commit this machine last restored from or pushed.
 * Lives outside `filesystem/` so restoring the archive never overwrites it.
 */
const SYNC_STATE_PATH = path.join(paths.base, 'sync-state.json');

function readSyncState() {
  try {
    return JSON.parse(fs.readFileSync(SYNC_STATE_PATH, 'utf8'));
  } catch {
    return null;
  }
}

function writeSyncState(baseCommit, username) {
  const state = {
    repo: envJson.BACKUP_REPO,
    username,
    baseCommit,
    host: os.hostname(),
    syncedAt: new Date().toISOString(),
  };
  fs.writeFileSync(SYNC_STATE_PATH, `${JSON.stringify(state, null, 2)}\n`);
}

/** Latest commit touching USERNAME/backup.enc, or null when no backup exists yet. */
async function latestBackupCommit(repoGit, username) {
  const log = await repoGit.getLog([`${username}/backup.enc`], 1);
  const latest = log.latest;
  if (!latest?.hash) return null;
  const host = /host=(\S+)/.exec(latest.message || '')?.[1];
  return { hash: latest.hash, date: latest.date, author: latest.author_name, host };
}

/**
 * Refuse to push when the remote backup has commits this machine has not synced with.
 * Pure decision logic; `state` is the value from sync-state.json (or null).
 */
export function assertBackupBasedOnRemote({ remote, state, username, repo, force }) {
  if (!remote || force) return;
  const knownBase = state && state.repo === repo && state.username === username ? state.baseCommit : null;
  if (knownBase === remote.hash) return;
  const who = remote.host || remote.author || 'another machine';
  const when = remote.date ? new Date(remote.date).toLocaleString() : 'unknown time';
  const reason = knownBase
    ? 'changed since this machine last synced'
    : 'has no sync record on this machine';
  throw new BackupConflictError(
    `Remote backup ${reason} (last pushed by ${who} at ${when}). ` +
      'Pushing now would replace that state.',
    remote,
  );
}

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

/**
 * Encrypt a file with AES-256-GCM. Format: IV (12) + ciphertext + authTag (16).
 */
async function encryptFile(inputPath, outputPath) {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  fs.writeFileSync(outputPath, iv);
  const out = createWriteStream(outputPath, { flags: 'a' });
  await pipeline(createReadStream(inputPath), cipher, out);
  fs.appendFileSync(outputPath, cipher.getAuthTag());
}

/**
 * Decrypt a file. Expects format: IV (12) + ciphertext + authTag (16).
 */
async function decryptFile(inputPath, outputPath) {
  const key = getEncryptionKey();
  const fd = fs.openSync(inputPath, 'r');
  const iv = Buffer.alloc(IV_LENGTH);
  fs.readSync(fd, iv, 0, IV_LENGTH, 0);
  const stat = fs.fstatSync(fd);
  const total = stat.size;
  const ciphertextLength = total - IV_LENGTH - AUTH_TAG_LENGTH;
  const ciphertext = Buffer.alloc(ciphertextLength);
  fs.readSync(fd, ciphertext, 0, ciphertextLength, IV_LENGTH);
  const authTag = Buffer.alloc(AUTH_TAG_LENGTH);
  fs.readSync(fd, authTag, 0, AUTH_TAG_LENGTH, IV_LENGTH + ciphertextLength);
  fs.closeSync(fd);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  fs.writeFileSync(outputPath, Buffer.concat([decipher.update(ciphertext), decipher.final()]));
}

function validateEnv() {
  if (!envJson.BACKUP_ENC_KEY) throw new Error('BACKUP_ENC_KEY is required');
  if (!envJson.BACKUP_TOKEN) throw new Error('BACKUP_TOKEN is required');
  if (!envJson.USERNAME) throw new Error('USERNAME is required');
  return envJson.USERNAME;
}

function emitStep(onStep, phase, state, detail) {
  onStep?.({ phase, state, detail });
}

function humanBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 1) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  let n = bytes;
  let u = 0;
  while (n >= 1024 && u < units.length - 1) {
    n /= 1024;
    u += 1;
  }
  return `${n.toFixed(u === 0 ? 0 : 1)} ${units[u]}`;
}

/**
 * Backup: archive filesystem dir to /tmp, encrypt, clone repo, refuse if remote changed since last sync
 * (unless force), push backup.enc to USERNAME/, validate, cleanup.
 * @param {{ onStep?: (e: { phase: string, state: string, detail?: unknown }) => void, force?: boolean }} [options]
 */
export async function backup(options = {}) {
  const { onStep, force = false } = options;
  const username = validateEnv();
  const workDir = path.join(os.tmpdir(), `backup-${Date.now()}`);
  const archivePath = path.join(workDir, 'archive.tar.gz');
  const encryptedPath = path.join(workDir, 'backup.enc');
  const quiet = { quiet: true };

  try {
    await fs.promises.mkdir(workDir, { recursive: true });

    emitStep(onStep, 'archive', 'start');
    await tar.c(
      { gzip: true, file: archivePath, cwd: paths.filesystem },
      ['.']
    );
    const archiveStat = await fs.promises.stat(archivePath).catch(() => null);
    emitStep(onStep, 'archive', 'done', { bytes: archiveStat?.size });

    emitStep(onStep, 'encrypt', 'start');
    await encryptFile(archivePath, encryptedPath);
    await fs.promises.unlink(archivePath);
    const encStat = await fs.promises.stat(encryptedPath).catch(() => null);
    emitStep(onStep, 'encrypt', 'done', { bytes: encStat?.size });

    emitStep(onStep, 'clone', 'start');
    await assertBackupRepositoryAccess(envJson.BACKUP_TOKEN, envJson.BACKUP_REPO);
    const cloneDir = path.join(workDir, 'repo');
    await fs.promises.mkdir(cloneDir, { recursive: true });
    const authUrl = buildAuthRepoUrl();
    const parentGit = new GitUtility(cloneDir);
    await parentGit.clone(authUrl, '.', quiet);
    const repoDir = cloneDir;
    const userDir = path.join(repoDir, username);
    await fs.promises.mkdir(userDir, { recursive: true });
    const repoGit = new GitUtility(repoDir);
    const remote = await latestBackupCommit(repoGit, username);
    assertBackupBasedOnRemote({
      remote,
      state: readSyncState(),
      username,
      repo: envJson.BACKUP_REPO,
      force,
    });
    emitStep(onStep, 'clone', 'done');

    emitStep(onStep, 'stage', 'start');
    const destEnc = path.join(userDir, 'backup.enc');
    await fs.promises.copyFile(encryptedPath, destEnc);
    await repoGit.setRemoteUrl('origin', authUrl);
    await repoGit.setLocalAuthor(getBackupUsername(), envJson.BACKUP_GITHUB_EMAIL);
    await repoGit.addFiles('./*', quiet);
    await repoGit.commit(`backup: ${new Date().toISOString()} host=${os.hostname()}`, quiet);
    emitStep(onStep, 'stage', 'done');

    emitStep(onStep, 'push', 'start');
    const statusBefore = await repoGit.getStatus(quiet);
    const branch = statusBefore?.current || 'main';
    await repoGit.push('origin', branch, quiet);
    emitStep(onStep, 'push', 'done', { branch });

    emitStep(onStep, 'validate', 'start');
    const status = await repoGit.getStatus(quiet);
    if (!status || status.ahead > 0) {
      throw new Error('Push validation failed: local is still ahead of remote');
    }
    const pushed = await latestBackupCommit(repoGit, username);
    writeSyncState(pushed?.hash, username);
    emitStep(onStep, 'validate', 'done');

    return {
      success: true,
      path: `${username}/backup.enc`,
      encryptedBytes: encStat?.size,
      encryptedLabel: encStat?.size ? humanBytes(encStat.size) : undefined,
    };
  } finally {
    await fs.promises.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Restore: clone repo, copy USERNAME/backup.enc, decrypt, extract to targetDir (default paths.filesystem).
 */
export async function restore(options = {}) {
  const { onStep } = options;
  const username = validateEnv();
  const targetDir = options.targetDir || paths.filesystem;
  const workDir = path.join(os.tmpdir(), `restore-${Date.now()}`);

  try {
    await fs.promises.mkdir(workDir, { recursive: true });

    emitStep(onStep, 'fetch', 'start');
    await assertBackupRepositoryAccess(envJson.BACKUP_TOKEN, envJson.BACKUP_REPO);
    const authUrl = buildAuthRepoUrl();
    const parentGit = new GitUtility(workDir);
    await parentGit.clone(authUrl, '.', { quiet: options.quiet !== false });

    const repoDir = workDir;
    const backupEncPath = path.join(repoDir, username, 'backup.enc');

    await fs.promises.access(backupEncPath);
    const pulled = await latestBackupCommit(new GitUtility(workDir), username);
    emitStep(onStep, 'fetch', 'done');

    emitStep(onStep, 'decrypt', 'start');
    const decryptedPath = path.join(workDir, 'restore.tar.gz');
    await decryptFile(backupEncPath, decryptedPath);
    emitStep(onStep, 'decrypt', 'done');

    emitStep(onStep, 'extract', 'start');
    const resolvedTarget = path.resolve(targetDir);
    await fs.promises.mkdir(resolvedTarget, { recursive: true });

    await tar.x({
      file: decryptedPath,
      cwd: resolvedTarget,
      strip: 0,
    });
    if (!options.targetDir && pulled) writeSyncState(pulled.hash, username);
    emitStep(onStep, 'extract', 'done');
    return { success: true, targetDir: resolvedTarget };
  } finally {
    await fs.promises.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * List backup history by reading git log for USERNAME/backup.enc in the backup repo.
 * Returns array of { hash, date, message, author }.
 */
export async function listBackups({ limit = 50 } = {}) {
  const username = validateEnv();
  const workDir = path.join(os.tmpdir(), `backup-history-${Date.now()}`);

  try {
    await fs.promises.mkdir(workDir, { recursive: true });

    await assertBackupRepositoryAccess(envJson.BACKUP_TOKEN, envJson.BACKUP_REPO);
    const authUrl = buildAuthRepoUrl();
    const parentGit = new GitUtility(workDir);
    await parentGit.clone(authUrl, '.');

    const repoGit = new GitUtility(workDir);
    const log = await repoGit.getLog([`${username}/backup.enc`], limit);

    return (log.all || []).map((c) => ({
      hash: c.hash,
      date: c.date,
      message: c.message,
      author: c.author_name,
    }));
  } finally {
    await fs.promises.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}
