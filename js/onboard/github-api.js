import got from 'got';
import { APPLIANCE_REPO_NAME } from './constants.js';

const GITHUB_API = 'https://api.github.com';

function api(token) {
  return got.extend({
    prefixUrl: GITHUB_API,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    responseType: 'json',
    timeout: { request: 30_000 },
  });
}

/** @returns {string} `owner/repo` from a GitHub HTTPS clone URL. */
export function backupRepoApiPath(backupRepoUrl) {
  const match = String(backupRepoUrl || '').match(/github\.com\/([^/]+)\/([^/.]+)/i);
  if (!match) {
    throw new Error('Invalid BACKUP_REPO URL');
  }
  return `${match[1]}/${match[2]}`;
}

export class BackupAccessError extends Error {
  constructor(message, { reason = 'auth' } = {}) {
    super(message);
    this.name = 'BackupAccessError';
    this.reason = reason;
  }
}

/**
 * Fail fast when BACKUP_TOKEN cannot reach the backup repo (expired/revoked PAT, etc.).
 * @param {string} token
 * @param {string} backupRepoUrl - env BACKUP_REPO
 */
export async function assertBackupRepositoryAccess(token, backupRepoUrl) {
  if (!token?.trim()) {
    throw new BackupAccessError('BACKUP_TOKEN is missing.');
  }
  const client = api(token);
  try {
    await client.get('user').json();
  } catch (err) {
    const status = err?.response?.statusCode;
    if (status === 401) {
      throw new BackupAccessError(
        'GitHub backup token is invalid or expired. Run `knack onboard` to sign in again.',
        { reason: 'auth' },
      );
    }
    throw err;
  }

  const repoPath = backupRepoApiPath(backupRepoUrl);
  try {
    await client.get(`repos/${repoPath}`).json();
  } catch (err) {
    const status = err?.response?.statusCode;
    if (status === 401 || status === 403) {
      throw new BackupAccessError(
        'GitHub backup token cannot access your knack-appliance repository. Run `knack onboard` to refresh it.',
        { reason: 'auth' },
      );
    }
    if (status === 404) {
      throw new BackupAccessError(
        `Backup repository ${repoPath} was not found on GitHub.`,
        { reason: 'missing' },
      );
    }
    throw err;
  }
}

export async function fetchAuthenticatedUser(token) {
  const client = api(token);
  const user = await client.get('user').json();
  const emails = await client.get('user/emails').json().catch(() => []);
  const primary =
    emails.find((e) => e.primary && e.verified)?.email ||
    emails.find((e) => e.verified)?.email ||
    user.email ||
    `${user.id}+${user.login}@users.noreply.github.com`;
  return {
    login: user.login,
    id: user.id,
    email: primary,
  };
}

export async function ensureApplianceRepo(token, owner) {
  const client = api(token);
  try {
    const existing = await client.get(`repos/${owner}/${APPLIANCE_REPO_NAME}`).json();
    return {
      created: false,
      htmlUrl: existing.html_url,
      cloneUrl: existing.clone_url,
      defaultBranch: existing.default_branch || 'main',
    };
  } catch (err) {
    const status = err?.response?.statusCode;
    if (status !== 404) {
      throw err;
    }
  }

  const created = await client
    .post('user/repos', {
      json: {
        name: APPLIANCE_REPO_NAME,
        private: true,
        auto_init: true,
        description: 'Knack encrypted appliance backup (backup.enc)',
      },
    })
    .json();

  return {
    created: true,
    htmlUrl: created.html_url,
    cloneUrl: created.clone_url,
    defaultBranch: created.default_branch || 'main',
  };
}

/** Whether `{owner}/backup.enc` exists in the appliance repo. */
export async function remoteBackupExists(token, owner) {
  const client = api(token);
  try {
    await client.get(`repos/${owner}/${APPLIANCE_REPO_NAME}/contents/${owner}/backup.enc`);
    return true;
  } catch (err) {
    if (err?.response?.statusCode === 404) {
      return false;
    }
    throw err;
  }
}