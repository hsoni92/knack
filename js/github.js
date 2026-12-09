import simpleGit from 'simple-git';
import { knackSpinner as ora } from './ui/spinner.js';
import { envJson } from './common.js';

const BACKUP_REPO_OWNER_RE = /^https?:\/\/[^/]+\/([^/#?]+)/;

export const getBackupUsername = () => {
  const match = envJson.BACKUP_REPO.match(BACKUP_REPO_OWNER_RE);
  if (!match) throw new Error('Invalid BACKUP_REPO URL: could not extract owner');
  return match[1];
};

/**
 * Build repo URL with PAT for authentication (PAT is not logged).
 * @param {string} [pat] - Personal access token. If omitted, uses envJson.BACKUP_TOKEN.
 * @returns {string} URL in form https://<pat>@github.com/owner/repo.git
 */
export function buildAuthRepoUrl(pat = envJson.BACKUP_TOKEN) {
  if (!pat) throw new Error('BACKUP_TOKEN or pat is required for buildAuthRepoUrl');
  const match = envJson.BACKUP_REPO.match(/^(https?:\/\/)([^/]+)\/(.+)$/);
  if (!match) throw new Error('Invalid BACKUP_REPO URL');
  const [, protocol, host, path] = match;
  return `${protocol}${pat}@${host}/${path}`;
}

class GitUtility {
  constructor(baseDir = process.cwd()) {
    this.git = simpleGit(baseDir);
  }

  /** Initialize a Git repository */
  async init() {
    try {
      await this.git.init();
      console.log('Initialized a new Git repository.');
    } catch (err) {
      console.error('Error initializing repository:', err);
    }
  }

  /** Clone a repository. Pass `{ quiet: true }` to skip the success line. */
  async clone(repoUrl, localPath = '.', options = {}) {
    await this.git.env('GIT_TERMINAL_PROMPT', '0').clone(repoUrl, localPath);
    if (!options.quiet) {
      ora().succeed('Repository cloned successfully');
    }
  }

  /** Check the status of the repository */
  async getStatus(options = {}) {
    try {
      const status = await this.git.status();
      if (!options.quiet) {
        ora().succeed(`Repository status: ${status.current}`);
      }
      return status;
    } catch (err) {
      console.error('Error getting status:', err);
    }
  }

  /** Stage files */
  async addFiles(pattern = './*', options = {}) {
    await this.git.add(pattern);
    if (!options.quiet) {
      ora().succeed(`Files matching pattern "${pattern}" added to staging`);
    }
  }

  /**
   * Set local (repo-only) author config so commits work when global git identity is not set.
   * @param {string} name - user.name for commits
   * @param {string} email - user.email for commits
   */
  async setLocalAuthor(name, email) {
    await this.git.raw(['config', '--local', 'user.name', name]);
    await this.git.raw(['config', '--local', 'user.email', email]);
  }

  /**
   * Set local (repo-only) user.name for commits.
   * @param {string} name - user.name
   */
  async setLocalUserName(name) {
    await this.git.raw(['config', '--local', 'user.name', name]);
  }

  /** Commit staged changes */
  async commit(message, options = {}) {
    const commitSummary = await this.git.commit(message);
    if (!options.quiet) {
      ora().succeed('Commit successful');
    }
    return commitSummary;
  }

  /** Push changes to a remote (remote can be a name like 'origin' or a full URL with credentials). */
  async push(remote = 'origin', branch = 'main', options = {}) {
    await this.git.push(remote, branch);
    if (!options.quiet) {
      const safeRemote = remote.includes('@') ? remote.replace(/https?:\/\/[^@]+@/, 'https://***@') : remote;
      ora().succeed(`Pushed changes to ${safeRemote}/${branch}`);
    }
  }

  /** Pull changes from a remote */
  async pull(remote = 'origin', branch = 'main') {
    try {
      const pullSummary = await this.git.pull(remote, branch);
      console.log(`Pulled changes from ${remote}/${branch}:`, pullSummary);
    } catch (err) {
      console.error('Error pulling changes:', err);
    }
  }

  /** Create a new branch */
  async createBranch(branchName) {
    try {
      await this.git.checkoutLocalBranch(branchName);
      console.log(`Created and switched to branch: ${branchName}`);
    } catch (err) {
      console.error('Error creating branch:', err);
    }
  }

  /** Merge a branch into the current branch */
  async mergeBranch(branchName) {
    try {
      const mergeSummary = await this.git.merge([branchName]);
      console.log(`Merged branch "${branchName}" into the current branch:`, mergeSummary);
    } catch (err) {
      console.error('Error merging branch:', err);
    }
  }

  /** Fetch updates from a remote */
  async fetch() {
    try {
      const fetchResult = await this.git.fetch();
      console.log('Fetched updates from remote:', fetchResult);
    } catch (err) {
      console.error('Error fetching updates:', err);
    }
  }

  /** Add a remote repository */
  async addRemote(name, url) {
    try {
      await this.git.addRemote(name, url);
      console.log(`Added remote "${name}" with URL "${url}"`);
    } catch (err) {
      console.error('Error adding remote:', err);
    }
  }

  /** Set remote URL (e.g. so push uses PAT). */
  async setRemoteUrl(name, url) {
    await this.git.raw(['remote', 'set-url', name, url]);
  }

  /** List remote repositories */
  async listRemotes() {
    try {
      const remotes = await this.git.getRemotes(true);
      console.log('Remote repositories:', remotes);
      return remotes;
    } catch (err) {
      console.error('Error listing remotes:', err);
    }
  }

  /**
   * Get commit log for the repository
   * @param {string[]} [files] - Optional file paths to filter the log
   * @param {number} [maxCount=50] - Maximum number of commits to return
   */
  async getLog(files = [], maxCount = 50) {
    try {
      const options = {
        '--max-count': maxCount,
      };
      if (files.length > 0) {
        options.file = files.join(' ');
      }
      const log = await this.git.log(options);
      return log;
    } catch (err) {
      console.error('Error getting log:', err);
      throw err;
    }
  }

  /** Execute a raw Git command */
  async runRawCommand(commandArgs) {
    try {
      const result = await this.git.raw(commandArgs);
      console.log(`Raw command executed: git ${commandArgs.join(' ')}`);
      return result;
    } catch (err) {
      console.error('Error executing raw command:', err);
    }
  }
};

export default GitUtility;

// gitutil.getStatus();
