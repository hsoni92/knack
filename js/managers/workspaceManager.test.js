import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import simpleGit from 'simple-git';
import {
  repoNameFromUrl,
  mainClonePath,
  workersRootDir,
  workerWorktreePath,
  branchForWorker,
  WorkspaceManager,
} from './workspaceManager.js';

async function initRepo(dir) {
  await fs.ensureDir(dir);
  const git = simpleGit(dir);
  await git.init(['-b', 'main']);
  await git.addConfig('user.email', 'test@example.com');
  await git.addConfig('user.name', 'Test User');
  await fs.writeFile(path.join(dir, 'README.md'), 'hello');
  await git.add('.');
  await git.commit('init');
  return git;
}

async function ensureLocalBranch(git, branch, from = 'main') {
  const { all } = await git.branchLocal();
  if (all.includes(branch)) {
    if ((await git.branchLocal()).current !== from) await git.checkout(from);
    return;
  }
  await git.checkoutLocalBranch(branch);
  await git.checkout(from);
}

describe('workspace path helpers', () => {
  it('repoNameFromUrl strips .git suffix', () => {
    expect(repoNameFromUrl('https://github.com/org/knack.git')).toBe('knack');
    expect(repoNameFromUrl('/local/path/foo')).toBe('foo');
  });

  it('resolves main clone and worker worktree paths under git-map directory', () => {
    const entry = { directory: 'projects/github' };
    const main = mainClonePath(entry, 'knack');
    expect(main).toBe(path.join(os.homedir(), 'projects/github', 'knack'));

    const workers = workersRootDir(main, 'knack');
    expect(workers).toBe(path.join(os.homedir(), 'projects/github', 'knack-workers'));

    const wt = workerWorktreePath(main, 'knack', 'oauth-fix');
    expect(wt).toBe(path.join(workers, 'oauth-fix'));
  });

  it('branchForWorker maps kinds to branch prefixes', () => {
    expect(branchForWorker('feature', 'oauth')).toBe('feature/oauth');
    expect(branchForWorker('enhancement', 'perf')).toBe('enhance/perf');
    expect(branchForWorker('bugfix', 'crash')).toBe('bugfix/crash');
  });
});

describe('WorkspaceManager (git worktrees)', () => {
  let home;
  let mainPath;
  let manager;
  let savedHome;

  beforeAll(async () => {
    savedHome = process.env.HOME;
    home = await fs.mkdtemp(path.join(os.tmpdir(), 'knack-ws-home-'));
    process.env.HOME = home;

    const projects = path.join(home, 'projects');
    mainPath = path.join(projects, 'demo');
    await initRepo(mainPath);

    manager = new WorkspaceManager();
    vi.spyOn(manager, 'resolveGitMapRepo').mockImplementation(async (name) => {
      if (name !== 'demo') return null;
      return {
        entry: { id: '1', directory: 'projects', git_credential_ref: 'cred' },
        repoUrl: 'https://example.com/demo.git',
        repoName: 'demo',
        baseBranch: 'main',
      };
    });
    vi.spyOn(manager.gitMap, 'sync').mockResolvedValue();
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    if (savedHome === undefined) delete process.env.HOME;
    else process.env.HOME = savedHome;
    await fs.remove(home);
  });

  it('init writes .knack metadata without syncing', async () => {
    const meta = await manager.init('demo', { sync: false });
    expect(meta.repoName).toBe('demo');
    expect(meta.mainPath).toBe(mainPath);
    expect(await fs.pathExists(path.join(mainPath, '.knack', 'workspace.json'))).toBe(true);
    expect(await fs.pathExists(path.join(mainPath, '.knack', 'workers.json'))).toBe(true);
  });

  it('init keeps .knack out of git status', async () => {
    await manager.init('demo', { sync: false });
    const git = simpleGit(mainPath);
    const status = await git.status();
    const knackPaths = status.files.map((f) => f.path).filter((p) => p.startsWith('.knack'));
    expect(knackPaths).toEqual([]);
    expect(await manager.isDirty(mainPath)).toBe(false);
  });

  it('workerAdd starts detached at git map base_branch', async () => {
    const git = simpleGit(mainPath);
    await ensureLocalBranch(git, 'develop');

    manager.resolveGitMapRepo.mockImplementation(async (name) => {
      if (name !== 'demo') return null;
      return {
        entry: { id: '1', directory: 'projects', git_credential_ref: 'cred' },
        repoUrl: 'https://example.com/demo.git',
        repoName: 'demo',
        baseBranch: 'develop',
      };
    });

    const row = await manager.workerAdd('demo', 'from-develop', { kind: 'feature' });
    expect(row.base).toBe('develop');
    expect(row.detached).toBe(true);
    expect(row.branch).toBeNull();

    const wtGit = simpleGit(row.worktreePath);
    const wtBranch = await wtGit.branchLocal();
    expect(wtBranch.current).not.toBe('develop');
    expect((await git.branchLocal()).current).toBe('main');

    const developSha = await git.revparse(['develop']);
    const wtSha = await wtGit.revparse(['HEAD']);
    expect(wtSha).toBe(developSha);

    await manager.workerRemove('demo', 'from-develop', { force: true });

    manager.resolveGitMapRepo.mockImplementation(async (name) => {
      if (name !== 'demo') return null;
      return {
        entry: { id: '1', directory: 'projects', git_credential_ref: 'cred' },
        repoUrl: 'https://example.com/demo.git',
        repoName: 'demo',
        baseBranch: 'main',
      };
    });
  });

  it('workerAdd detached does not block main from using base branch', async () => {
    const git = simpleGit(mainPath);
    await ensureLocalBranch(git, 'develop');
    await git.checkout('develop');

    manager.resolveGitMapRepo.mockImplementation(async (name) => {
      if (name !== 'demo') return null;
      return {
        entry: { id: '1', directory: 'projects', git_credential_ref: 'cred' },
        repoUrl: 'https://example.com/demo.git',
        repoName: 'demo',
        baseBranch: 'develop',
      };
    });

    const row = await manager.workerAdd('demo', 'oauth-fix', { kind: 'bugfix' });
    expect(row.detached).toBe(true);
    expect((await git.branchLocal()).current).toBe('develop');

    manager.resolveGitMapRepo.mockImplementation(async (name) => {
      if (name !== 'demo') return null;
      return {
        entry: { id: '1', directory: 'projects', git_credential_ref: 'cred' },
        repoUrl: 'https://example.com/demo.git',
        repoName: 'demo',
        baseBranch: 'main',
      };
    });
  });

  it('workerAdd --branch creates a branch when requested', async () => {
    const row = await manager.workerAdd('demo', 'forked', { kind: 'bugfix', branch: 'bugfix/forked' });
    expect(row.branch).toBe('bugfix/forked');
    expect(row.detached).toBeFalsy();
    expect((await simpleGit(row.worktreePath).branchLocal()).current).toBe('bugfix/forked');
    await manager.workerRemove('demo', 'forked', { force: true });
  });

  it('workerRemove drops the worktree from disk and index', async () => {
    const workPath = workerWorktreePath(mainPath, 'demo', 'oauth-fix');
    const result = await manager.workerRemove('demo', 'oauth-fix', { force: true });
    expect(result.removed).toBe('oauth-fix');
    expect(await fs.pathExists(workPath)).toBe(false);
  });

  it('resolveWorkspaceRepoFromPath detects main clone and worker worktrees', async () => {
    await manager.init('demo', { sync: false });
    const mainResolved = await manager.resolveWorkspaceRepoFromPath(mainPath);
    expect(mainResolved?.repoName).toBe('demo');
    expect(mainResolved?.role).toBe('main');

    const mainGit = simpleGit(mainPath);
    await ensureLocalBranch(mainGit, 'develop');
    manager.resolveGitMapRepo.mockImplementation(async (name) => {
      if (name !== 'demo') return null;
      return {
        entry: { id: '1', directory: 'projects', git_credential_ref: 'cred' },
        repoUrl: 'https://example.com/demo.git',
        repoName: 'demo',
        baseBranch: 'develop',
      };
    });
    await manager.workerAdd('demo', 'ctx-test', { kind: 'chore' });
    const workPath = workerWorktreePath(mainPath, 'demo', 'ctx-test');
    const workerResolved = await manager.resolveWorkspaceRepoFromPath(workPath);
    expect(workerResolved?.repoName).toBe('demo');
    expect(workerResolved?.role).toBe('worker');
    expect(workerResolved?.slug).toBe('ctx-test');
  });
});