import fs from 'fs-extra';
import path from 'path';
import os from 'os';
import { input, select, confirm } from '@inquirer/prompts';
import { knackSpinner as ora } from '../ui/spinner.js';
import simpleGit from 'simple-git';
import { execa } from 'execa';
import {
  GitMap,
  gitMapRepoUrl,
  gitMapRepoBaseBranch,
  GIT_MAP_DEFAULT_BASE_BRANCH,
  getCredentialDetails,
  buildCloneAuthUrl,
  applyGitCredentialIdentity,
  applyOriginRemoteCredential,
} from './gitManager.js';
import { paths } from '../common.js';

export const WORKER_KINDS = Object.freeze([
  'bugfix',
  'feature',
  'enhancement',
  'chore',
]);

const KIND_BRANCH_PREFIX = Object.freeze({
  bugfix: 'bugfix',
  feature: 'feature',
  enhancement: 'enhance',
  chore: 'chore',
});

const SLUG_PATTERN = /^[a-z0-9][a-z0-9._-]*$/i;
const KNACK_DIR = '.knack';
const WORKSPACE_META = 'workspace.json';
const WORKERS_META = 'workers.json';

const promptContext = { output: process.stderr };

export function repoNameFromUrl(repoUrl) {
  return path.basename(String(repoUrl).replace(/\.git$/, ''));
}

function validateSlug(slug) {
  const trimmed = String(slug ?? '').trim();
  if (!trimmed) return 'Worker slug cannot be empty.';
  if (!SLUG_PATTERN.test(trimmed)) {
    return 'Slug may only contain letters, numbers, dots, underscores, and hyphens.';
  }
  return true;
}

function knackDir(mainPath) {
  return path.join(mainPath, KNACK_DIR);
}

function workersMetaPath(mainPath) {
  return path.join(knackDir(mainPath), WORKERS_META);
}

function workspaceMetaPath(mainPath) {
  return path.join(knackDir(mainPath), WORKSPACE_META);
}

export function mainClonePath(mapEntry, repoName) {
  const dir = String(mapEntry.directory ?? '').trim().replace(/^\/+/, '');
  return path.join(os.homedir(), dir, repoName);
}

export function workersRootDir(mainPath, repoName) {
  const parent = path.dirname(mainPath);
  return path.join(parent, `${repoName}-workers`);
}

export function workerWorktreePath(mainPath, repoName, slug) {
  return path.join(workersRootDir(mainPath, repoName), slug);
}

/** @deprecated alias — workers are independent clones at this path */
export const workerClonePath = workerWorktreePath;

export function workerDiskPath(row) {
  return row?.clonePath ?? row?.worktreePath ?? '';
}

export function branchForWorker(kind, slug) {
  const prefix = KIND_BRANCH_PREFIX[kind] ?? kind;
  return `${prefix}/${slug}`;
}


/** Best-effort default branch from local clone (origin/HEAD or current branch). */
export async function detectDefaultBranch(repoPath) {
  const git = simpleGit(repoPath);
  try {
    const ref = await git.raw(['symbolic-ref', 'refs/remotes/origin/HEAD']);
    const match = String(ref).trim().match(/refs\/remotes\/origin\/(.+)$/);
    if (match?.[1]) return match[1];
  } catch {
    /* no origin/HEAD */
  }
  try {
    const branch = await git.branchLocal();
    if (branch.current) return branch.current;
  } catch {
    /* not a repo */
  }
  return null;
}

async function readJson(file, fallback) {
  if (!(await fs.pathExists(file))) return fallback;
  return fs.readJson(file);
}

async function writeJson(file, data) {
  await fs.ensureDir(path.dirname(file));
  await fs.writeJson(file, data, { spaces: 2 });
}

/** Keep local `.knack` metadata out of `git status` (exclude + skip-worktree). */
async function shieldKnackMetadataFromGit(repoPath) {
  const git = simpleGit(repoPath);
  if (!(await git.checkIsRepo())) return;

  const commonDir = path.resolve(
    repoPath,
    String(await git.revparse(['--git-common-dir'])).trim()
  );
  const excludePath = path.join(commonDir, 'info', 'exclude');
  const excludePattern = `${KNACK_DIR}/`;

  await fs.ensureDir(path.dirname(excludePath));
  let excludeBody = '';
  if (await fs.pathExists(excludePath)) {
    excludeBody = await fs.readFile(excludePath, 'utf8');
  }
  const hasPattern = excludeBody
    .split('\n')
    .some((line) => line.trim() === excludePattern);
  if (!hasPattern) {
    const prefix = excludeBody.length && !excludeBody.endsWith('\n') ? '\n' : '';
    await fs.appendFile(excludePath, `${prefix}${excludePattern}\n`);
  }

  const listed = await git.raw(['ls-files', '--', KNACK_DIR]).catch(() => '');
  const tracked = String(listed)
    .trim()
    .split('\n')
    .filter(Boolean);
  for (const file of tracked) {
    await git.raw(['update-index', '--skip-worktree', '--', file]);
  }
}

export class WorkspaceManager {
  constructor() {
    this.gitMap = new GitMap();
  }

  /** @returns {Promise<{ entry: object, repoUrl: string, repoName: string, baseBranch: string } | null>} */
  async resolveGitMapRepo(repoName) {
    const needle = String(repoName ?? '').trim();
    if (!needle) return null;
    const items = await this.gitMap.list();
    for (const entry of items) {
      const repos = entry.repositories ?? [];
      for (const raw of repos) {
        const repoUrl = gitMapRepoUrl(raw);
        const baseBranch = gitMapRepoBaseBranch(raw);
        const name = repoNameFromUrl(repoUrl);
        if (name === needle || repoUrl === needle || repoUrl.endsWith(`/${needle}.git`)) {
          return { entry, repoUrl, repoName: name, baseBranch };
        }
      }
    }
    return null;
  }

  async resolveWorkerBaseRef(mainPath, explicitBase, mapBase) {
    const git = simpleGit(mainPath);
    const refExists = async (ref) =>
      git
        .raw(['rev-parse', '--verify', ref])
        .then((s) => String(s).trim())
        .catch(() => null);

    const override = explicitBase?.trim();
    if (override) {
      if (override === 'HEAD' || (await refExists(override))) return override;
      throw new Error(`Base ref not found: ${override}`);
    }

    const candidates = [
      mapBase,
      await detectDefaultBranch(mainPath),
      GIT_MAP_DEFAULT_BASE_BRANCH,
      'HEAD',
    ].filter(Boolean);

    const seen = new Set();
    for (const candidate of candidates) {
      if (seen.has(candidate)) continue;
      seen.add(candidate);
      if (candidate === 'HEAD' || (await refExists(candidate))) return candidate;
    }

    const preferred = mapBase ?? GIT_MAP_DEFAULT_BASE_BRANCH;
    throw new Error(`Base ref not found: ${preferred}`);
  }

  async listGitMapRepoChoices() {
    const items = await this.gitMap.list();
    const choices = [];
    for (const entry of items) {
      for (const raw of entry.repositories ?? []) {
        const repoName = repoNameFromUrl(gitMapRepoUrl(raw));
        choices.push({
          name: `${repoName}  (${entry.directory})`,
          value: repoName,
        });
      }
    }
    return choices;
  }

  async isInitialized(repoName) {
    const resolved = await this.resolveGitMapRepo(repoName);
    if (!resolved) return false;
    const mainPath = mainClonePath(resolved.entry, resolved.repoName);
    return fs.pathExists(workspaceMetaPath(mainPath));
  }

  async getWorkspaceRecord(repoName) {
    const resolved = await this.resolveGitMapRepo(repoName);
    if (!resolved) {
      throw new Error(`Repository not found in git map: ${repoName}. Run: knack git map add`);
    }
    const mainPath = mainClonePath(resolved.entry, resolved.repoName);
    const meta = await readJson(workspaceMetaPath(mainPath), null);
    if (!meta) {
      throw new Error(
        `Workspace not initialized for ${resolved.repoName}. Run: knack workspace init ${resolved.repoName}`
      );
    }
    return {
      ...resolved,
      mainPath,
      meta,
    };
  }

  async list() {
    const items = await this.gitMap.list();
    const rows = [];
    for (const entry of items) {
      for (const raw of entry.repositories ?? []) {
        const repoName = repoNameFromUrl(gitMapRepoUrl(raw));
        const mainPath = mainClonePath(entry, repoName);
        const meta = await readJson(workspaceMetaPath(mainPath), null);
        if (!meta) continue;
        const workers = await this.listWorkers(repoName);
        rows.push({
          repoName,
          directory: entry.directory,
          mainPath,
          workers: workers.length,
          initializedAt: meta.initializedAt,
        });
      }
    }
    return rows.sort((a, b) => a.repoName.localeCompare(b.repoName));
  }

  async listForTable() {
    const rows = await this.list();
    return Promise.all(
      rows.map(async (row) => ({
        repo: row.repoName,
        mapDir: row.directory,
        mainPath: row.mainPath,
        branch: await this.getGitBranch(row.mainPath),
        workers: row.workers,
        dirty: await this.isDirty(row.mainPath),
      }))
    );
  }

  async listWithWorkers() {
    const tableRows = await this.listForTable();
    return Promise.all(
      tableRows.map(async (workspace) => ({
        workspace,
        workers: await this.listWorkersForTable(workspace.repo),
      }))
    );
  }

  async listAllWorkersForTable() {
    const workspaces = await this.list();
    const rows = [];
    for (const ws of workspaces) {
      const workerRows = await this.listWorkersForTable(ws.repoName);
      for (const w of workerRows) {
        rows.push({ repo: ws.repoName, ...w });
      }
    }
    return rows.sort(
      (a, b) => a.repo.localeCompare(b.repo) || a.slug.localeCompare(b.slug)
    );
  }

  /**
   * Resolve workspace repo (and worker slug) from a path inside main clone or a worker clone.
   * @param {string} [startPath]
   * @returns {Promise<{ repoName: string, mainPath: string, role: 'main' | 'worker', slug?: string } | null>}
   */
  async resolveWorkspaceRepoFromPath(startPath = process.cwd()) {
    let current = path.resolve(startPath);
    const root = path.parse(current).root;

    while (current !== root) {
      const mainMeta = path.join(current, KNACK_DIR, WORKSPACE_META);
      if (await fs.pathExists(mainMeta)) {
        const meta = await readJson(mainMeta, null);
        if (meta?.repoName) {
          return { repoName: meta.repoName, mainPath: current, role: 'main' };
        }
      }

      const parent = path.dirname(current);
      const parentBase = path.basename(parent);
      if (parentBase.endsWith('-workers')) {
        const repoName = parentBase.slice(0, -'-workers'.length);
        const slug = path.basename(current);
        const mapParent = path.dirname(parent);
        const mainPath = path.join(mapParent, repoName);
        if (await fs.pathExists(workspaceMetaPath(mainPath))) {
          return { repoName, mainPath, role: 'worker', slug };
        }
      }

      current = parent;
    }
    return null;
  }

  async init(repoName, { sync = true } = {}) {
    const resolved = await this.resolveGitMapRepo(repoName);
    if (!resolved) {
      throw new Error(`Repository not found in git map: ${repoName}`);
    }

    if (sync) {
      const spinner = ora(`Syncing clone for ${resolved.repoName}…`).start();
      try {
        await this.gitMap.sync({ repo: resolved.repoName });
        spinner.succeed(`Synced ${resolved.repoName}`);
      } catch (err) {
        spinner.fail(`Sync failed: ${err.message}`);
        throw err;
      }
    }

    const mainPath = mainClonePath(resolved.entry, resolved.repoName);
    if (!(await fs.pathExists(path.join(mainPath, '.git')))) {
      throw new Error(`Clone missing at ${mainPath}. Run: knack git map-sync --repo ${resolved.repoName}`);
    }

    const meta = {
      repoName: resolved.repoName,
      gitmapId: resolved.entry.id,
      directory: resolved.entry.directory,
      repositoryUrl: resolved.repoUrl,
      gitCredentialRef: resolved.entry.git_credential_ref,
      mainPath,
      initializedAt: new Date().toISOString(),
    };

    const credential = await getCredentialDetails(
      resolved.entry.git_credential_ref,
      resolved.repoUrl,
      'json'
    );
    if (credential) {
      await applyGitCredentialIdentity(mainPath, credential);
      await applyOriginRemoteCredential(mainPath, credential);
    }

    await fs.ensureDir(knackDir(mainPath));
    await writeJson(workspaceMetaPath(mainPath), meta);
    await writeJson(workersMetaPath(mainPath), { workers: {} });
    await shieldKnackMetadataFromGit(mainPath);

    return meta;
  }

  async getMainPath(repoName) {
    const { mainPath } = await this.getWorkspaceRecord(repoName);
    if (!(await fs.pathExists(mainPath))) {
      throw new Error(`Main clone missing: ${mainPath}`);
    }
    return mainPath;
  }

  /**
   * Resolve a workspace or worker directory from an exact or fuzzy input.
   * Throws a clarifying error with "Did you mean: ..." when ambiguous.
   */
  async resolveNavigationTarget(input) {
    const query = String(input ?? '').trim();
    if (!query) {
      throw new Error('Workspace or worker name is required.');
    }

    const groups = await this.listWithWorkers();
    const candidates = [];
    for (const { workspace, workers } of groups) {
      candidates.push({
        type: 'workspace',
        label: workspace.repo,
        matchKeys: [workspace.repo],
        path: workspace.mainPath || workspace.path,
      });
      for (const w of workers) {
        candidates.push({
          type: 'worker',
          label: `${workspace.repo}/${w.slug}`,
          matchKeys: [w.slug, `${workspace.repo}/${w.slug}`],
          path: w.path,
        });
      }
    }

    if (candidates.length === 0) {
      throw new Error('No workspaces found. Run: knack workspace init <repo>');
    }

    const q = query.toLowerCase();

    // 1. Exact match (case-insensitive)
    const exact = candidates.filter((c) => c.matchKeys.some((k) => k.toLowerCase() === q));
    if (exact.length === 1) {
      if (!(await fs.pathExists(exact[0].path))) {
        throw new Error(`Target directory missing: ${exact[0].path}`);
      }
      return exact[0].path;
    }
    if (exact.length > 1) {
      throw new Error(`Ambiguous target "${query}". Did you mean: ${exact.map((c) => c.label).join(', ')}?`);
    }

    // 2. Substring match, then subsequence fuzzy match
    const isSubsequence = (needle, haystack) => {
      let i = 0;
      for (const ch of haystack) {
        if (ch === needle[i]) i += 1;
        if (i === needle.length) return true;
      }
      return false;
    };

    let matches = candidates.filter((c) => c.matchKeys.some((k) => k.toLowerCase().includes(q)));
    if (matches.length === 0) {
      matches = candidates.filter((c) => c.matchKeys.some((k) => isSubsequence(q, k.toLowerCase())));
    }

    if (matches.length === 1) {
      if (!(await fs.pathExists(matches[0].path))) {
        throw new Error(`Target directory missing: ${matches[0].path}`);
      }
      return matches[0].path;
    }
    if (matches.length > 1) {
      throw new Error(`Multiple matches for "${query}". Did you mean: ${matches.map((c) => c.label).join(', ')}?`);
    }

    throw new Error(`No workspace or worker matching "${query}".`);
  }

  async readWorkersIndex(mainPath) {
    const data = await readJson(workersMetaPath(mainPath), { workers: {} });
    return data.workers ?? {};
  }

  async writeWorkersIndex(mainPath, workers) {
    await writeJson(workersMetaPath(mainPath), { workers });
  }

  async listWorkers(repoName) {
    const { mainPath } = await this.getWorkspaceRecord(repoName);
    const index = await this.readWorkersIndex(mainPath);
    const list = Object.entries(index).map(([slug, row]) => ({
      slug,
      ...row,
    }));
    return list.sort((a, b) => a.slug.localeCompare(b.slug));
  }

  async listWorkersForTable(repoName) {
    const workers = await this.listWorkers(repoName);
    return Promise.all(
      workers.map(async (w) => {
        const diskPath = workerDiskPath(w);
        return {
          slug: w.slug,
          kind: w.kind,
          path: diskPath,
          branch: await this.getGitBranch(diskPath),
          dirty: await this.isDirty(diskPath),
          ahead: await this.getAheadBehind(diskPath).then((x) => x.ahead),
          behind: await this.getAheadBehind(diskPath).then((x) => x.behind),
        };
      })
    );
  }

  /**
   * Fresh git clone for a worker (independent of main workspace checkout).
   * @param {{ authUrl: string, clonePath: string, branch: string, credential: object }} params
   */
  async provisionWorkerClone({ authUrl, clonePath, branch, credential }) {
    await fs.ensureDir(path.dirname(clonePath));

    const runClone = async (extraArgs = []) => {
      const git = simpleGit();
      await git.env('GIT_TERMINAL_PROMPT', '0').clone(authUrl, clonePath, extraArgs);
    };

    try {
      await runClone(['--branch', branch]);
    } catch (err) {
      const msg = String(err?.message ?? err);
      if (!/remote branch.*not found|could not find remote branch|not found in upstream/i.test(msg)) {
        throw err;
      }
      await runClone();
      const workerGit = simpleGit(clonePath);
      await workerGit.fetch('origin', branch).catch(() => workerGit.fetch());
      await workerGit.checkout(branch);
    }

    await applyGitCredentialIdentity(clonePath, credential);
  }

  async workerAdd(repoName, slug, options = {}) {
    const kind = options.kind ?? 'feature';
    if (!WORKER_KINDS.includes(kind)) {
      throw new Error(`Invalid kind. Use one of: ${WORKER_KINDS.join(', ')}`);
    }

    const slugCheck = validateSlug(slug);
    if (slugCheck !== true) throw new Error(slugCheck);

    const { mainPath, meta, baseBranch: mapBase } = await this.getWorkspaceRecord(repoName);
    const index = await this.readWorkersIndex(mainPath);
    if (index[slug]) {
      throw new Error(`Worker already exists: ${slug}`);
    }

    const clonePath = workerClonePath(mainPath, repoName, slug);
    const base = await this.resolveWorkerBaseRef(mainPath, options.base, mapBase);
    const branch = options.branch?.trim() || base;

    if (await fs.pathExists(clonePath)) {
      throw new Error(`Worker path already exists: ${clonePath}`);
    }

    const credRef = meta.gitCredentialRef;
    const repoUrl = meta.repositoryUrl;
    if (!credRef || !repoUrl) {
      throw new Error('Workspace metadata missing repository URL or credential. Re-run: knack workspace init');
    }

    const credential = await getCredentialDetails(credRef, repoUrl, 'json');
    if (!credential) {
      throw new Error(`Git credential not found: ${credRef}`);
    }
    const authUrl = buildCloneAuthUrl(credential, repoUrl);

    const spinner = ora(`Cloning worker ${slug} → ${branch}`).start();
    try {
      await this.provisionWorkerClone({ authUrl, clonePath, branch, credential });
      spinner.succeed(`Worker ${slug} at ${clonePath}`);
    } catch (err) {
      spinner.fail(`Worker clone failed`);
      await fs.remove(clonePath).catch(() => {});
      throw err;
    }

    const row = {
      kind,
      branch,
      clonePath,
      worktreePath: clonePath,
      base,
      repositoryUrl: repoUrl,
      createdAt: new Date().toISOString(),
    };
    index[slug] = row;
    await this.writeWorkersIndex(mainPath, index);
    await shieldKnackMetadataFromGit(mainPath);

    return row;
  }

  async workerRemove(repoName, slug, { force = false } = {}) {
    const { mainPath } = await this.getWorkspaceRecord(repoName);
    const index = await this.readWorkersIndex(mainPath);
    const row = index[slug];
    if (!row) {
      throw new Error(`Worker not found: ${slug}`);
    }

    const diskPath = workerDiskPath(row);
    if (!force && (await this.isDirty(diskPath))) {
      throw new Error(`Worker has uncommitted changes. Commit or use: knack workspace worker remove ${repoName} ${slug} -f`);
    }

    const spinner = ora(`Removing worker ${slug}`).start();
    try {
      if (await fs.pathExists(diskPath)) {
        await fs.remove(diskPath);
      }
      spinner.succeed(`Removed worker ${slug}`);
    } catch (err) {
      spinner.fail(`Worker remove failed: ${err.message}`);
      throw err;
    }

    delete index[slug];
    await this.writeWorkersIndex(mainPath, index);
    return { removed: slug, clonePath: diskPath, worktreePath: diskPath };
  }

  /**
   * Unregister a workspace: remove all workers and `.knack` metadata.
   * @param {string} repoName
   * @param {{ force?: boolean, deleteClones?: boolean }} [options]
   */
  async remove(repoName, { force = false, deleteClones = false } = {}) {
    const { mainPath } = await this.getWorkspaceRecord(repoName);
    const workers = await this.listWorkers(repoName);

    for (const w of workers) {
      const diskPath = workerDiskPath(w);
      if (!force && diskPath && (await this.isDirty(diskPath))) {
        throw new Error(
          `Worker "${w.slug}" has uncommitted changes. Commit or use: knack workspace remove ${repoName} -f`
        );
      }
    }

    if (deleteClones && !force && (await this.isDirty(mainPath))) {
      throw new Error(
        `Main clone has uncommitted changes. Commit or use: knack workspace remove ${repoName} -f --delete-clones`
      );
    }

    const spinner = ora(`Removing workspace ${repoName}`).start();
    const removedWorkers = [];
    try {
      for (const w of workers) {
        await this.workerRemove(repoName, w.slug, { force: true });
        removedWorkers.push(w.slug);
      }

      const workersRoot = workersRootDir(mainPath, repoName);
      if (await fs.pathExists(workersRoot)) {
        await fs.remove(workersRoot);
      }

      if (deleteClones) {
        if (await fs.pathExists(mainPath)) {
          await fs.remove(mainPath);
        }
      } else if (await fs.pathExists(knackDir(mainPath))) {
        await fs.remove(knackDir(mainPath));
      }

      spinner.succeed(`Removed workspace ${repoName}`);
    } catch (err) {
      spinner.fail(`Workspace remove failed: ${err.message}`);
      throw err;
    }

    return {
      repoName,
      mainPath,
      removedWorkers,
      deleteClones,
    };
  }

  async getWorkerPath(repoName, slug) {
    const { mainPath } = await this.getWorkspaceRecord(repoName);
    const index = await this.readWorkersIndex(mainPath);
    const row = index[slug];
    if (!row) throw new Error(`Worker not found: ${slug}`);
    const diskPath = workerDiskPath(row);
    if (!(await fs.pathExists(diskPath))) {
      throw new Error(`Worker clone missing on disk: ${diskPath}`);
    }
    return diskPath;
  }

  async getGitBranch(workPath) {
    if (!(await fs.pathExists(workPath))) return '-';
    const git = simpleGit(workPath);
    if (!(await git.checkIsRepo())) return '-';
    const branchInfo = await git.branchLocal();
    if (branchInfo.current) return branchInfo.current;
    const short = await git.revparse(['--short', 'HEAD']).catch(() => null);
    return short ? `detached@${short}` : '-';
  }

  async isDirty(workPath) {
    if (!(await fs.pathExists(workPath))) return false;
    const git = simpleGit(workPath);
    if (!(await git.checkIsRepo())) return false;
    const status = await git.status();
    return status.files.length > 0;
  }

  async getAheadBehind(workPath) {
    if (!(await fs.pathExists(workPath))) return { ahead: 0, behind: 0 };
    const git = simpleGit(workPath);
    if (!(await git.checkIsRepo())) return { ahead: 0, behind: 0 };
    const status = await git.status();
    return { ahead: status.ahead ?? 0, behind: status.behind ?? 0 };
  }

  async gitStatusSnapshot(workPath) {
    const snapshot = {
      workPath,
      exists: await fs.pathExists(workPath),
      isGitRepo: false,
      branch: null,
      dirty: null,
      ahead: null,
      behind: null,
      lastCommit: null,
    };
    if (!snapshot.exists) {
      snapshot.message = 'Path does not exist.';
      return snapshot;
    }
    const git = simpleGit(workPath);
    snapshot.isGitRepo = await git.checkIsRepo();
    if (!snapshot.isGitRepo) {
      snapshot.message = 'Not a git repository.';
      return snapshot;
    }
    const [branchInfo, gitStatus, logInfo] = await Promise.all([
      git.branchLocal(),
      git.status(),
      git.log({ maxCount: 1 }).catch(() => ({ latest: null })),
    ]);
    if (branchInfo.current) {
      snapshot.branch = branchInfo.current;
    } else {
      const short = await git.revparse(['--short', 'HEAD']).catch(() => null);
      snapshot.branch = short ? `detached@${short}` : null;
    }
    snapshot.dirty = gitStatus.files.length > 0;
    snapshot.ahead = gitStatus.ahead ?? 0;
    snapshot.behind = gitStatus.behind ?? 0;
    if (logInfo.latest) {
      snapshot.lastCommit = {
        hash: logInfo.latest.hash,
        shortHash: logInfo.latest.hash.slice(0, 7),
        message: logInfo.latest.message,
        date: logInfo.latest.date,
      };
    }
    return snapshot;
  }

  async getWorkspaceStatus(repoName) {
    const { mainPath, meta, repoName: name } = await this.getWorkspaceRecord(repoName);
    const main = await this.gitStatusSnapshot(mainPath);
    const workers = await this.listWorkers(repoName);
    const workerStatuses = await Promise.all(
      workers.map(async (w) => ({
        slug: w.slug,
        kind: w.kind,
        branch: w.branch,
        ...(await this.gitStatusSnapshot(workerDiskPath(w))),
      }))
    );
    return {
      repoName: name,
      mainPath,
      meta,
      main,
      workers: workerStatuses,
    };
  }

  async getWorkerStatus(repoName, slug) {
    const workPath = await this.getWorkerPath(repoName, slug);
    const { mainPath } = await this.getWorkspaceRecord(repoName);
    const index = await this.readWorkersIndex(mainPath);
    const row = index[slug];
    return {
      repoName,
      slug,
      kind: row?.kind,
      branch: row?.branch,
      ...(await this.gitStatusSnapshot(workPath)),
    };
  }

  async resolveMakefilePath(workPath) {
    const candidates = ['Makefile', 'makefile', 'GNUmakefile'];
    for (const name of candidates) {
      const candidatePath = path.join(workPath, name);
      if (await fs.pathExists(candidatePath)) {
        return candidatePath;
      }
    }
    return null;
  }

  async runMake(repoName, slug, makeArgs = []) {
    const workPath = await this.getWorkerPath(repoName, slug);
    const targets = Array.isArray(makeArgs)
      ? makeArgs.map((arg) => String(arg).trim()).filter(Boolean)
      : [];
    if (targets.length === 0) {
      throw new Error('Make target is required. Usage: knack workspace worker make <repo> <slug> <target>');
    }
    const makefilePath = await this.resolveMakefilePath(workPath);
    if (!makefilePath) {
      throw new Error(`Makefile not found in worker tree: ${workPath}`);
    }
    await execa('make', targets, { cwd: workPath, stdio: 'inherit' });
    return {
      repo: repoName,
      worker: slug,
      workPath,
      makefile: makefilePath,
      command: `make ${targets.join(' ')}`,
    };
  }
}

export async function resolveWorkspaceInitInput({ repo } = {}) {
  const manager = new WorkspaceManager();
  let repoName = String(repo ?? '').trim();

  if (!repoName) {
    const choices = await manager.listGitMapRepoChoices();
    if (choices.length === 0) {
      throw new Error('No repositories in git map. Add one: knack git map add');
    }
    repoName = await select({
      message: 'Repository to initialize as workspace:',
      choices,
    });
  }

  return { repoName };
}

export async function promptSequenceInitWorkspace(opts = {}) {
  const manager = new WorkspaceManager();
  const payload = await resolveWorkspaceInitInput(opts);
  const result = await manager.init(payload.repoName);
  console.log(`Workspace ready: ${result.mainPath}`);
  return result;
}

export async function resolveWorkerAddInput({ repo, slug, kind } = {}) {
  const manager = new WorkspaceManager();
  let repoName = String(repo ?? '').trim();
  let workerSlug = String(slug ?? '').trim();
  let workerKind = kind?.trim();

  if (!repoName) {
    const workspaces = await manager.list();
    if (workspaces.length === 0) {
      throw new Error('No workspaces. Run: knack workspace init <repo>');
    }
    repoName = await select({
      message: 'Workspace (repo):',
      choices: workspaces.map((w) => ({ name: w.repoName, value: w.repoName })),
    });
  }

  if (!workerSlug) {
    workerSlug = await input({
      message: 'Worker slug (e.g. oauth-401):',
      validate: validateSlug,
    });
    workerSlug = workerSlug.trim();
  } else {
    const v = validateSlug(workerSlug);
    if (v !== true) throw new Error(v);
  }

  if (!workerKind) {
    workerKind = await select({
      message: 'Kind:',
      choices: WORKER_KINDS.map((k) => ({ name: k, value: k })),
    });
  }

  return { repoName, slug: workerSlug, kind: workerKind };
}

export async function promptSequenceAddWorker(opts = {}) {
  const manager = new WorkspaceManager();
  const payload = await resolveWorkerAddInput(opts);
  const result = await manager.workerAdd(payload.repoName, payload.slug, { kind: payload.kind });
  console.log(`Branch: ${result.branch}`);
  console.log(`Path: ${result.clonePath ?? result.worktreePath}`);
  return result;
}

export async function promptSequenceWorkerStatus(repo) {
  const manager = new WorkspaceManager();
  let repoName = String(repo ?? '').trim();
  if (!repoName) {
    const workspaces = await manager.list();
    if (workspaces.length === 0) {
      throw new Error('No workspaces initialized.');
    }
    repoName = await select({
      message: 'Workspace:',
      choices: workspaces.map((w) => ({ name: w.repoName, value: w.repoName })),
    });
  }
  const status = await manager.getWorkspaceStatus(repoName);
  return status;
}

export async function promptSequenceRemoveWorker(repo, slug, opts = {}) {
  const manager = new WorkspaceManager();
  let repoName = String(repo ?? '').trim();
  let workerSlug = String(slug ?? '').trim();

  if (!repoName) {
    const workspaces = await manager.list();
    repoName = await select({
      message: 'Workspace:',
      choices: workspaces.map((w) => ({ name: w.repoName, value: w.repoName })),
    });
  }

  const workers = await manager.listWorkers(repoName);
  if (workers.length === 0) {
    throw new Error(`No workers in ${repoName}`);
  }

  if (!workerSlug) {
    workerSlug = await select({
      message: 'Worker to remove:',
      choices: workers.map((w) => ({
        name: `${w.slug} (${w.branch})`,
        value: w.slug,
      })),
    });
  }

  const row = workers.find((w) => w.slug === workerSlug);
  if (!opts.force) {
    const ok = await confirm(
      {
        message: `Remove worker "${workerSlug}" and clone ${workerDiskPath(row)}?`,
        default: false,
      },
      promptContext
    );
    if (!ok) {
      console.log('Cancelled.');
      return null;
    }
  }

  return manager.workerRemove(repoName, workerSlug, { force: Boolean(opts.force) });
}

export async function resolveWorkspaceRemoveInput({ repo } = {}) {
  const manager = new WorkspaceManager();
  let repoName = String(repo ?? '').trim();

  if (!repoName) {
    const workspaces = await manager.list();
    if (workspaces.length === 0) {
      throw new Error('No workspaces initialized.');
    }
    repoName = await select({
      message: 'Workspace to remove:',
      choices: workspaces.map((w) => ({ name: w.repoName, value: w.repoName })),
    });
  }

  return { repoName };
}

export async function promptSequenceRemoveWorkspace(repo, opts = {}) {
  const manager = new WorkspaceManager();
  const payload = await resolveWorkspaceRemoveInput({ repo });
  const { mainPath } = await manager.getWorkspaceRecord(payload.repoName);
  const workers = await manager.listWorkers(payload.repoName);
  const deleteClones = Boolean(opts.deleteClones);

  if (!opts.force) {
    const detail = deleteClones
      ? `Delete workspace "${payload.repoName}", all workers, and main clone ${mainPath}?`
      : `Unregister workspace "${payload.repoName}" (${workers.length} worker${workers.length === 1 ? '' : 's'}), keeping main clone at ${mainPath}?`;
    const ok = await confirm({ message: detail, default: false }, promptContext);
    if (!ok) {
      console.log('Cancelled.');
      return null;
    }
  }

  return manager.remove(payload.repoName, {
    force: Boolean(opts.force),
    deleteClones,
  });
}