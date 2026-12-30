import fs from 'fs-extra';
import path from 'path';
import os from 'os';
import { v4 as uuidv4 } from 'uuid';
import { first, omit } from 'lodash-es';
import { input, select, search, confirm } from '@inquirer/prompts';
import prettyjson from 'prettyjson';
import { knackSpinner as ora } from '../ui/spinner.js';
import simpleGit from 'simple-git';
import axios from 'axios';
import LowDB from '../database/jsondb.js';
import GitUtility from '../github.js';
import { paths, readlineInstance, jsonDatabases } from '../common.js';
import { decryptItems, decryptItem } from '../utils/dataManager.js';

fs.ensureDirSync(paths.key_storage);
fs.ensureDirSync(paths.jsondb);

export const GIT_MAP_DEFAULT_BASE_BRANCH = 'main';

export const GIT_PROVIDERS = ['github', 'gitlab', 'bitbucket'];

export const PROVIDER_HOSTS = {
  github: 'github.com',
  gitlab: 'gitlab.com',
  bitbucket: 'bitbucket.org',
};

/** Detect git provider (github, gitlab, bitbucket) from token prefix, or null if unknown. */
export function detectProviderFromToken(token) {
  const t = String(token ?? '').trim();
  if (!t) return null;
  if (/^(github_pat_|gh[pousr]_)/.test(t)) return 'github';
  if (/^gl(pat|oas|prt|cbt|dt)-/.test(t)) return 'gitlab';
  if (/^(ATBB|ATCTT)/.test(t)) return 'bitbucket';
  return null;
}

async function resolveCredentialProvider(cred, credManager) {
  if (cred.provider && GIT_PROVIDERS.includes(cred.provider)) {
    return cred.provider;
  }
  const fullCred = await credManager.getCredentialById(cred.id);
  let detected = detectProviderFromToken(fullCred?.token);
  if (!detected) {
    const lowerName = String(cred.name ?? '').toLowerCase();
    detected = GIT_PROVIDERS.find((p) => lowerName.includes(p)) || 'github';
  }
  await credManager.updateCredential(cred.id, { provider: detected });
  return detected;
}

/** Normalize legacy string URLs and `{ url, base_branch }` records from gitmap.json. */
export function normalizeGitMapRepository(raw) {
  if (typeof raw === 'string') {
    const url = raw.trim();
    return { url, base_branch: GIT_MAP_DEFAULT_BASE_BRANCH };
  }
  if (raw && typeof raw === 'object') {
    const url = String(raw.url ?? raw.repository ?? '').trim();
    const base_branch =
      String(raw.base_branch ?? raw.baseBranch ?? GIT_MAP_DEFAULT_BASE_BRANCH).trim() ||
      GIT_MAP_DEFAULT_BASE_BRANCH;
    return { url, base_branch };
  }
  return { url: '', base_branch: GIT_MAP_DEFAULT_BASE_BRANCH };
}

export function gitMapRepoUrl(raw) {
  return normalizeGitMapRepository(raw).url;
}

export function gitMapRepoBaseBranch(raw) {
  return normalizeGitMapRepository(raw).base_branch;
}

export function normalizeGitMapRepositories(repos) {
  return (Array.isArray(repos) ? repos : [])
    .map(normalizeGitMapRepository)
    .filter((row) => row.url);
}

class GitManager {
  constructor(dbFile = `${paths.jsondb}/${jsonDatabases.GIT_CREDENTIALS}`) {
    this.db = new LowDB(dbFile);
  }

  async addCredential({ name, username, token, provider }) {
    const resolvedProvider =
      (provider && GIT_PROVIDERS.includes(provider) ? provider : null) ||
      detectProviderFromToken(token) ||
      'github';
    const entry = {
      id: uuidv4(),
      name,
      username,
      token,
      provider: resolvedProvider,
    };
    await this.db.add(entry);
    return entry;
  }

  async getAllCredentials() {
    let result = await this.db.getAll();
    result = result.map(item => omit(item, ['token']));
    return result;
  }

  async getCredentialById(id) {
    const item = await this.db.getBy({ id });
    return item ? decryptItem(item, jsonDatabases.GIT_CREDENTIALS) : item;
  }

  updateCredential(id, updates) {
    this.db.update({ id }, updates);
    return this.getCredentialById(id);
  }

  async deleteCredential(id) {
    return await this.db.delete({ id });
  }

  async findByName(name) {
    const items = await this.db.findBy('name', name);
    return decryptItems(items, jsonDatabases.GIT_CREDENTIALS);
  }

  credentialExists(id) {
    return this.db.exists({ id });
  }

  clearAllCredentials() {
    this.db.clear();
  }

  countCredentials() {
    return this.db.count();
  }
}

class GitMap {
  constructor(dbFile = `${paths.jsondb}/${jsonDatabases.GITMAP}`) {
    this.db = new LowDB(dbFile);
  }

  async add({ directory, git_credential_ref, repositories }) {
    const dir = directory?.trim();
    const credRef = git_credential_ref?.trim();
    const repos = normalizeGitMapRepositories(repositories);

    if (!dir) throw new Error('directory is required');
    if (!credRef) throw new Error('git_credential_ref is required');
    if (repos.length === 0) throw new Error('repositories must be a non-empty array of URLs');

    const entry = {
      id: uuidv4(),
      directory: dir,
      git_credential_ref: credRef,
      repositories: repos,
    };
    await this.db.add(entry);
    return entry;
  }

  async remove(id) {
    return await this.db.delete({ id });
  }

  async list() {
    return await this.db.getAll();
  }

  async sync(options = {}) {
    const basePath = options.basePath ?? os.homedir();
    const repoFilter = options.repo?.trim();

    const loadSpinner = ora('Loading git map...').start();
    const items = await this.db.getAll();
    loadSpinner.succeed(`Loaded ${items.length} git map entr${items.length === 1 ? 'y' : 'ies'}`);

    const totalRepos = items.reduce((sum, item) => sum + (item.repositories?.length ?? 0), 0);
    if (totalRepos === 0) {
      ora().info('No repositories to sync');
      return;
    }
    ora().info(`Total repositories across all entries: ${totalRepos}`);

    if (repoFilter) {
      const matchedRepos = items.flatMap((item) => {
        const repos = Array.isArray(item.repositories) ? item.repositories : [];
        return repos.filter((raw) => {
          const repoUrl = gitMapRepoUrl(raw);
          const repoName = path.basename(repoUrl.replace(/\.git$/, ''));
          return repoUrl === repoFilter || repoName === repoFilter;
        });
      });
      if (matchedRepos.length === 0) {
        ora().fail(`No repository matched filter: ${repoFilter}`);
        return;
      }
      ora().info(`Filtering sync to ${matchedRepos.length} repo match${matchedRepos.length === 1 ? '' : 'es'} for "${repoFilter}"`);
    }

    for (const item of items) {
      if (!item.repositories?.length) continue;

      const repositoriesToSync = item.repositories.filter((raw) => {
        if (!repoFilter) return true;
        const repoUrl = gitMapRepoUrl(raw);
        const repoName = path.basename(repoUrl.replace(/\.git$/, ''));
        return repoUrl === repoFilter || repoName === repoFilter;
      });
      if (!repositoriesToSync.length) continue;

      const dirSpinner = ora(`Syncing directory: ${item.directory} (${repositoriesToSync.length} repos)`).start();
      const targetRoot = path.join(basePath, item.directory);
      fs.ensureDirSync(targetRoot);
      const git = new GitUtility(targetRoot);

      try {
        for (const raw of repositoriesToSync) {
          const repoUrl = gitMapRepoUrl(raw);
          const repoName = path.basename(repoUrl.replace(/\.git$/, ''));
          const repoPath = path.join(targetRoot, repoName);
          const alreadyExists = await fs.pathExists(repoPath) && await fs.pathExists(path.join(repoPath, '.git'));

          const credSpinner = ora(`Resolving credential for ${item.git_credential_ref}...`).start();
          const cred = await getCredentialDetails(item.git_credential_ref, repoUrl, 'json');
          if (!cred) {
            credSpinner.fail(`Credential not found: ${item.git_credential_ref}`);
            throw new Error(`Credential not found: ${item.git_credential_ref}`);
          }
          credSpinner.succeed('Credential resolved');

          if (alreadyExists) {
            await applyGitCredentialIdentity(repoPath, cred);
            await applyOriginRemoteCredential(repoPath, cred);
            ora().succeed(`Skipped (already exists): ${repoName} — identity and origin from git map`);
            continue;
          }

          const authUrl = buildCloneAuthUrl(cred, repoUrl);
          const cloneSpinner = ora(`Cloning ${repoName}...`).start();
          await git.clone(authUrl, repoName);
          await applyGitCredentialIdentity(repoPath, cred);
          await applyOriginRemoteCredential(repoPath, cred, { validate: false });
          cloneSpinner.succeed(`Cloned ${repoName}`);
        }
        dirSpinner.succeed(`Synced directory: ${item.directory}`);
      } catch (err) {
        dirSpinner.fail(`Failed syncing ${item.directory}: ${err.message}`);
        throw err;
      }
    }
  }

  /** Print mapped repos with copy-pasteable clone commands (prettyjson). */
  async dryRun(options = {}) {
    const basePath = options.basePath ?? os.homedir();
    const repoFilter = options.repo?.trim();
    const items = await this.db.getAll();

    if (items.length === 0) {
      console.log(prettyjson.render({ message: 'No git map entries' }));
      return;
    }

    const output = [];
    for (const item of items) {
      const repositories = (item.repositories ?? []).filter((raw) => {
        if (!repoFilter) return true;
        const repoUrl = gitMapRepoUrl(raw);
        const repoName = path.basename(repoUrl.replace(/\.git$/, ''));
        return repoUrl === repoFilter || repoName === repoFilter;
      });
      if (repositories.length === 0) continue;

      const entry = {
        directory: item.directory,
        credential: item.git_credential_ref,
        repositories: []
      };

      for (const raw of repositories) {
        const repoUrl = gitMapRepoUrl(raw);
        const baseBranch = gitMapRepoBaseBranch(raw);
        const repoName = path.basename(repoUrl.replace(/\.git$/, ''));
        const target = path.join(basePath, item.directory, repoName);
        const cred = await getCredentialDetails(item.git_credential_ref, repoUrl, 'json');

        if (!cred) {
          entry.repositories.push({
            name: repoName,
            url: repoUrl,
            base_branch: baseBranch,
            target,
            error: `Credential not found: ${item.git_credential_ref}`
          });
          continue;
        }

        entry.repositories.push({
          name: repoName,
          url: repoUrl,
          base_branch: baseBranch,
          target,
          clone: `git clone ${buildCloneAuthUrl(cred, repoUrl)}`
        });
      }

      if (entry.repositories.length > 0) output.push(entry);
    }

    if (output.length === 0) {
      const message = repoFilter
        ? `No repository matched filter: ${repoFilter}`
        : 'No repositories in git map';
      console.log(prettyjson.render({ message }));
      return;
    }

    console.log(prettyjson.render(output));
  }
}

const askQuestion = (question) => {
  return new Promise((resolve) => {
    readlineInstance.question(question, (answer) => {
      resolve(answer.trim());
    });
  });
};

function stripAuthFromRemoteUrl(url) {
  return url.replace(/^(https?:\/\/)[^@]+@/, '$1');
}

function redactAuthUrl(url) {
  return url.includes('@') ? url.replace(/https?:\/\/[^@]+@/, 'https://***@') : url;
}

async function validateAuthRemoteUrl(authUrl) {
  await simpleGit().raw(['ls-remote', authUrl, 'HEAD']);
}

/** Strip scheme and embedded credentials; return host/path for clone URLs. */
function normalizeRepoHostPath(repoAddress) {
  const trimmed = String(repoAddress ?? '').trim();
  if (!trimmed) {
    throw new Error('Repository URL is required');
  }

  if (trimmed.startsWith('git@')) {
    const match = trimmed.match(/^git@([^:]+):(.+)$/);
    if (!match) {
      throw new Error(`Invalid git SSH URL: ${trimmed}`);
    }
    return `${match[1]}/${match[2]}`;
  }

  try {
    const url = new URL(trimmed);
    const pathPart = `${url.pathname}${url.search}${url.hash}`.replace(/^\//, '');
    return pathPart ? `${url.host}/${pathPart}` : url.host;
  } catch {
    return trimmed
      .replace(/^https?:\/\//, '')
      .replace(/^[^@/]+@/, '');
  }
}

/** Local git author from a git map / knack credential record. */
export function identityFromGitCredential(credential) {
  const username = String(credential?.username ?? '').trim();
  if (!username) return null;
  return {
    name: username,
    email: `${username}@users.noreply.github.com`,
  };
}

/** Set repo-local user.name and user.email from mapped credential (not global git config). */
export async function applyGitCredentialIdentity(repoPath, credential) {
  const identity = identityFromGitCredential(credential);
  if (!identity) return;
  await new GitUtility(repoPath).setLocalAuthor(identity.name, identity.email);
}

/**
 * Embed stored credential into origin (HTTPS only). Skips when origin already matches.
 * @param {string} repoPath
 * @param {{ username: string, token: string }} credential
 * @param {{ validate?: boolean }} [options]
 */
export async function applyOriginRemoteCredential(repoPath, credential, { validate = true } = {}) {
  const git = simpleGit(repoPath);
  if (!(await git.checkIsRepo())) {
    throw new Error('Not a git repository');
  }

  const remotes = await git.getRemotes(true);
  const origin = remotes.find((remote) => remote.name === 'origin');
  if (!origin) return;

  const currentUrl = origin.refs.fetch || origin.refs.push;
  if (!currentUrl) return;

  if (/^git@/.test(currentUrl) || /^ssh:\/\//.test(currentUrl)) {
    return;
  }

  const cleanUrl = stripAuthFromRemoteUrl(currentUrl);
  const authUrl = buildCloneAuthUrl(credential, cleanUrl);
  if (authUrl === currentUrl) return;

  if (validate) {
    await validateAuthRemoteUrl(authUrl);
  }

  await new GitUtility(repoPath).setRemoteUrl('origin', authUrl);
}

/** HTTPS clone URL with embedded credentials (no `git clone` prefix). */
export function buildCloneAuthUrl(credential, repoAddress) {
  const hostPath = normalizeRepoHostPath(repoAddress);

  if (hostPath.includes('bitbucket.org')) {
    return `https://x-bitbucket-api-token-auth:${credential.token}@${hostPath}`;
  }

  return `https://${credential.username}:${credential.token}@${hostPath}`;
}

// Return credential details for a given name
export async function getCredentialDetails(name, repoAddress, format = 'json') {
  const manager = new GitManager();
  let result = await manager.findByName(name);
  if (result.length === 0) return '';
  result = first(result);

  if (format === 'command') {
    return `git clone ${buildCloneAuthUrl(result, repoAddress)}`;
  }

  return result;
}

export async function setOriginRemoteAuth(credentialName, cwd = process.cwd()) {
  const name = credentialName?.trim();
  if (!name) throw new Error('Credential name is required');

  const git = simpleGit(cwd);
  const isRepo = await git.checkIsRepo();
  if (!isRepo) throw new Error('Not a git repository');

  const remotes = await git.getRemotes(true);
  const origin = remotes.find((remote) => remote.name === 'origin');
  if (!origin) throw new Error('Remote "origin" not found');

  const currentUrl = origin.refs.fetch || origin.refs.push;
  if (!currentUrl) throw new Error('Remote "origin" has no URL');

  if (/^git@/.test(currentUrl) || /^ssh:\/\//.test(currentUrl)) {
    throw new Error('SSH remotes are not supported; use an HTTPS origin URL');
  }

  const cleanUrl = stripAuthFromRemoteUrl(currentUrl);

  const credSpinner = ora(`Resolving credential for ${name}...`).start();
  const credential = await getCredentialDetails(name, cleanUrl, 'json');
  if (!credential) {
    credSpinner.fail(`Credential not found: ${name}`);
    throw new Error(`Credential not found: ${name}`);
  }
  credSpinner.succeed('Credential resolved');

  const authUrl = buildCloneAuthUrl(credential, cleanUrl);
  if (authUrl === currentUrl) {
    ora().succeed(`Origin already uses credential "${name}": ${redactAuthUrl(authUrl)}`);
    return;
  }

  const updateSpinner = ora('Validating access and updating origin...').start();
  try {
    await applyOriginRemoteCredential(cwd, credential, { validate: true });
    updateSpinner.succeed(`Updated origin remote URL: ${redactAuthUrl(authUrl)}`);
  } catch (err) {
    updateSpinner.fail('Access validation failed');
    throw new Error(`Could not access remote with credential "${name}": ${err.message}`);
  }
}

const validateRepoInput = (value) => {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) {
    return 'Repository name or URL cannot be empty.';
  }
  if (/^https?:\/\//.test(trimmed) || /^git@/.test(trimmed)) {
    return true;
  }
  if (/\s/.test(trimmed)) {
    return 'Repository name cannot contain spaces.';
  }
  const cleaned = trimmed.replace(/^\/+|\/+$/g, '');
  if (!cleaned || cleaned.split('/').some((part) => !part)) {
    return 'Enter a valid repository name (e.g. my-repo, org/my-repo, or https://...).';
  }
  return true;
};

/** Compose a full repository URL from a repo name, owner/repo, or full URL. */
export function composeRepoUrl(repoInput, username, provider = 'github') {
  const trimmed = String(repoInput ?? '').trim();
  if (!trimmed) {
    throw new Error('Repository name or URL cannot be empty.');
  }
  if (/^https?:\/\//.test(trimmed) || /^git@/.test(trimmed)) {
    return trimmed;
  }
  const host = PROVIDER_HOSTS[provider] || 'github.com';
  const cleaned = trimmed.replace(/^\/+|\/+$/g, '');
  const withGit = cleaned.endsWith('.git') ? cleaned : `${cleaned}.git`;
  if (withGit.includes('/')) {
    return `https://${host}/${withGit}`;
  }
  if (!username) {
    throw new Error('Git account username is required to compose repository URL.');
  }
  return `https://${host}/${username}/${withGit}`;
}

function normalizeRepoUrlKey(url) {
  return String(url ?? '').trim().toLowerCase().replace(/\.git$/, '');
}

async function listProviderRepos(provider, username, token) {
  const timeout = 8000;
  if (provider === 'github') {
    const res = await axios.get('https://api.github.com/user/repos?per_page=100&sort=updated', {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
      timeout,
    });
    return (res.data || []).map((r) => ({ name: r.full_name, url: r.clone_url }));
  }
  if (provider === 'gitlab') {
    const res = await axios.get('https://gitlab.com/api/v4/projects?membership=true&per_page=100&order_by=updated_at', {
      headers: { 'PRIVATE-TOKEN': token },
      timeout,
    });
    return (res.data || []).map((r) => ({ name: r.path_with_namespace, url: r.http_url_to_repo }));
  }
  if (provider === 'bitbucket') {
    const auth = Buffer.from(`${username}:${token}`).toString('base64');
    const res = await axios.get('https://api.bitbucket.org/2.0/repositories?role=member&pagelen=100', {
      headers: { Authorization: `Basic ${auth}` },
      timeout,
    });
    return (res.data?.values || []).map((r) => {
      const httpsClone = r.links?.clone?.find((c) => c.name === 'https')?.href;
      return {
        name: r.full_name,
        url: httpsClone
          ? stripAuthFromRemoteUrl(httpsClone)
          : `https://bitbucket.org/${r.full_name}.git`,
      };
    });
  }
  return [];
}

async function validateRepoAccess(credentialName, repoUrl) {
  const spinner = ora(`Validating ${repoUrl}...`).start();
  try {
    const credDetails = await getCredentialDetails(credentialName, repoUrl, 'json');
    if (!credDetails) {
      throw new Error(`Credential not found: ${credentialName}`);
    }
    const authUrl = buildCloneAuthUrl(credDetails, repoUrl);
    await validateAuthRemoteUrl(authUrl);
    spinner.succeed(`Validated ${repoUrl}`);
  } catch (err) {
    spinner.fail(`Validation failed for ${repoUrl}`);
    throw new Error(`Could not access ${repoUrl} with credential "${credentialName}": ${err.message}`);
  }
}

/** Resolve git map add input from CLI flags and/or interactive prompts. */
export async function resolveGitMapAddInput({
  dir,
  credential,
  repo = [],
  base,
} = {}) {
  let directory = dir?.trim() || '';
  let git_credential_ref = credential?.trim() || '';
  const defaultBase =
    String(base ?? GIT_MAP_DEFAULT_BASE_BRANCH).trim() || GIT_MAP_DEFAULT_BASE_BRANCH;

  const credManager = new GitManager();
  const credentials = await credManager.getAllCredentials();
  if (credentials.length === 0) {
    throw new Error('No Git credentials found. Add one first: knack git add');
  }

  if (!git_credential_ref) {
    git_credential_ref = await select({
      message: 'Select Git account:',
      choices: credentials.map((cred) => ({
        name: `${cred.name} (${cred.username})`,
        value: cred.name
      }))
    });
  }

  const selectedCred = credentials.find((cred) => cred.name === git_credential_ref);
  if (!selectedCred) {
    throw new Error(`Git credential not found: ${git_credential_ref}`);
  }

  const provider = await resolveCredentialProvider(selectedCred, credManager);
  const host = PROVIDER_HOSTS[provider] || 'github.com';

  if (!directory) {
    directory = `Projects/${selectedCred.name}`;
  }

  const rawRepos = (Array.isArray(repo) ? repo : []).map((r) => String(r).trim()).filter(Boolean);
  let repositories = [];
  if (rawRepos.length > 0) {
    const composed = rawRepos.map((r) => composeRepoUrl(r, selectedCred.username, provider));
    for (const url of composed) {
      await validateRepoAccess(git_credential_ref, url);
    }
    repositories = normalizeGitMapRepositories(composed).map((row) => ({
      url: row.url,
      base_branch: defaultBase,
    }));
  }

  const promptBaseBranch = async () => {
    const value = await input({
      message: 'Default base branch for workers:',
      default: defaultBase,
    });
    const trimmed = String(value).trim();
    return trimmed || defaultBase;
  };

  if (repositories.length === 0) {
    const gitMap = new GitMap();
    const existingEntries = await gitMap.list();
    const mappedUrls = new Set(
      existingEntries.flatMap((e) =>
        normalizeGitMapRepositories(e.repositories).map((r) => normalizeRepoUrlKey(r.url))
      )
    );

    let remoteRepos = [];
    const fullCred = await credManager.getCredentialById(selectedCred.id);
    if (fullCred?.token) {
      const fetchSpinner = ora(`Fetching ${provider} repositories for ${selectedCred.username}...`).start();
      try {
        remoteRepos = await listProviderRepos(provider, selectedCred.username, fullCred.token);
        fetchSpinner.succeed(`Loaded ${remoteRepos.length} repositories from ${provider}`);
      } catch {
        fetchSpinner.warn(`Could not list ${provider} repositories; falling back to manual input`);
      }
    }

    let addMore = true;
    while (addMore) {
      let url = '';
      if (remoteRepos.length > 0) {
        const MANUAL_VALUE = '__manual__';
        const selected = await search({
          message: 'Select repository to map:',
          source: async (term = '') => {
            const query = term.trim().toLowerCase();
            const matches = remoteRepos
              .filter((r) => !query || r.name.toLowerCase().includes(query))
              .map((r) => {
                const isMapped = mappedUrls.has(normalizeRepoUrlKey(r.url));
                return {
                  name: r.name,
                  value: r.url,
                  disabled: isMapped ? '(already mapped)' : false,
                };
              });
            return [
              ...matches,
              { name: 'Enter repository name/URL manually...', value: MANUAL_VALUE },
            ];
          },
        });
        if (selected !== MANUAL_VALUE) {
          url = selected;
        }
      }

      if (!url) {
        const repoInput = await input({
          message: `Repository name or URL (e.g. my-repo -> ${host}/${selectedCred.username}/my-repo):`,
          validate: validateRepoInput
        });
        url = composeRepoUrl(repoInput, selectedCred.username, provider);
      }

      await validateRepoAccess(git_credential_ref, url);
      mappedUrls.add(normalizeRepoUrlKey(url));
      repositories.push({
        url,
        base_branch: await promptBaseBranch(),
      });
      addMore = await confirm({
        message: 'Add another repository?',
        default: false
      });
    }
  }

  return { directory, git_credential_ref, repositories };
}

export async function promptSequenceAddCredential() {
  const manager = new GitManager();

  try {
    let name = '';
    while (!name) {
      name = (await askQuestion('Name (Alias): ')).trim();
      if (!name) {
        console.log('Name cannot be empty. Please try again.');
      }
    }

    let username = '';
    while (!username) {
      username = (await askQuestion('Git Username: ')).trim();
      if (!username) {
        console.log('Username cannot be empty. Please try again.');
      }
    }

    let token = '';
    while (!token) {
      token = (await askQuestion('Personal Access Token: ')).trim();
      if (!token) {
        console.log('Token cannot be empty. Please try again.');
      }
    }

    const detectedProvider = detectProviderFromToken(token);
    const provider = await select({
      message: detectedProvider
        ? `Git platform (auto-detected: ${detectedProvider}):`
        : 'Git platform:',
      default: detectedProvider || 'github',
      choices: [
        { name: 'GitHub', value: 'github' },
        { name: 'GitLab', value: 'gitlab' },
        { name: 'Bitbucket', value: 'bitbucket' },
      ],
    });

    await manager.addCredential({ name, username, token, provider });
    console.log('Credential added successfully.');
  } catch (error) {
    console.error('Error adding credential:', error.message);
  } finally {
    readlineInstance.close();
  }
}

export { GitManager, GitMap };
