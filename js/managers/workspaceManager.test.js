import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import simpleGit from 'simple-git';
import * as gitManager from './gitManager.js';
import {
  repoNameFromUrl,
  mainClonePath,
  workersRootDir,
  workerClonePath,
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

  it('resolves main clone and worker clone paths under git-map directory', () => {
    const entry = { directory: 'projects/github' };
    const main = mainClonePath(entry, 'knack');
    expect(main).toBe(path.join(os.homedir(), 'projects/github', 'knack'));

    const workers = workersRootDir(main, 'knack');
    expect(workers).toBe(path.join(os.homedir(), 'projects/github', 'knack-workers'));

    const wt = workerClonePath(main, 'knack', 'oauth-fix');
    expect(wt).toBe(path.join(workers, 'oauth-fix'));
  });

  it('branchForWorker maps kinds to branch prefixes', () => {
    expect(branchForWorker('feature', 'oauth')).toBe('feature/oauth');
    expect(branchForWorker('enhancement', 'perf')).toBe('enhance/perf');
    expect(branchForWorker('bugfix', 'crash')).toBe('bugfix/crash');
  });
});

describe('WorkspaceManager (independent worker clones)', () => {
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
    vi.spyOn(gitManager, 'getCredentialDetails').mockResolvedValue({
      username: 'test',
      token: 'test-token',
    });

    vi.spyOn(manager, 'provisionWorkerClone').mockImplementation(async ({ clonePath, branch }) => {
      await simpleGit().clone(mainPath, clonePath);
      const workerGit = simpleGit(clonePath);
      if (branch && branch !== 'main') {
        const { all } = await workerGit.branchLocal();
        if (!all.includes(branch)) {
          await workerGit.checkoutLocalBranch(branch);
        } else {
          await workerGit.checkout(branch);
        }
      }
    });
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

  it('workerAdd clones at git map base_branch independently of main', async () => {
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
    expect(row.branch).toBe('develop');
    expect(row.clonePath).toBe(workerClonePath(mainPath, 'demo', 'from-develop'));

    const wtGit = simpleGit(row.clonePath);
    expect((await wtGit.branchLocal()).current).toBe('develop');
    expect((await git.branchLocal()).current).toBe('main');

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

  it('main and worker can both use develop without branch lock', async () => {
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
    expect((await simpleGit(row.clonePath).branchLocal()).current).toBe('develop');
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

  it('workerRemove drops the clone from disk and index', async () => {
    const workPath = workerClonePath(mainPath, 'demo', 'oauth-fix');
    const result = await manager.workerRemove('demo', 'oauth-fix', { force: true });
    expect(result.removed).toBe('oauth-fix');
    expect(await fs.pathExists(workPath)).toBe(false);
  });

  it('resolveWorkspaceRepoFromPath detects main clone and worker clones', async () => {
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
    const workPath = workerClonePath(mainPath, 'demo', 'ctx-test');
    const workerResolved = await manager.resolveWorkspaceRepoFromPath(workPath);
    expect(workerResolved?.repoName).toBe('demo');
    expect(workerResolved?.role).toBe('worker');
    expect(workerResolved?.slug).toBe('ctx-test');

    const workerRows = await manager.listWorkersForTable('demo');
    expect(workerRows.find((r) => r.slug === 'ctx-test')?.path).toBe(workPath);
  });

  it('remove drops .knack metadata and keeps the main clone by default', async () => {
    await manager.init('demo', { sync: false });
    const knackMeta = path.join(mainPath, '.knack');
    expect(await fs.pathExists(knackMeta)).toBe(true);

    const result = await manager.remove('demo', { force: true });
    expect(result.deleteClones).toBe(false);
    expect(await fs.pathExists(knackMeta)).toBe(false);
    expect(await fs.pathExists(mainPath)).toBe(true);
    expect(await manager.isInitialized('demo')).toBe(false);
  });

  it('remove --delete-clones removes the main clone from disk', async () => {
    const scratchHome = await fs.mkdtemp(path.join(os.tmpdir(), 'knack-ws-rm-'));
    const savedHome = process.env.HOME;
    process.env.HOME = scratchHome;

    try {
      const projects = path.join(scratchHome, 'projects');
      const clonePath = path.join(projects, 'demo');
      await initRepo(clonePath);

      const localManager = new WorkspaceManager();
      vi.spyOn(localManager, 'resolveGitMapRepo').mockResolvedValue({
        entry: { id: '1', directory: 'projects', git_credential_ref: 'cred' },
        repoUrl: 'https://example.com/demo.git',
        repoName: 'demo',
        baseBranch: 'main',
      });
      vi.spyOn(localManager.gitMap, 'sync').mockResolvedValue();

      await localManager.init('demo', { sync: false });
      const result = await localManager.remove('demo', { force: true, deleteClones: true });
      expect(result.deleteClones).toBe(true);
      expect(await fs.pathExists(clonePath)).toBe(false);
    } finally {
      process.env.HOME = savedHome;
      await fs.remove(scratchHome);
    }
  });
});

describe('resolveNavigationTarget', () => {
  it('resolves unique workspace, worker, and fuzzy matches, and clarifies ambiguous ones', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'knack-nav-'));
    const knackPath = path.join(tmpDir, 'knack');
    const workerAuthPath = path.join(tmpDir, 'knack-workers', 'oauth-fix');
    const workerUiPath = path.join(tmpDir, 'knack-workers', 'ui-polish');
    const otherPath = path.join(tmpDir, 'other-app');
    await fs.ensureDir(knackPath);
    await fs.ensureDir(workerAuthPath);
    await fs.ensureDir(workerUiPath);
    await fs.ensureDir(otherPath);

    try {
      const localManager = new WorkspaceManager();
      vi.spyOn(localManager, 'listWithWorkers').mockResolvedValue([
        {
          workspace: { repo: 'knack', path: knackPath },
          workers: [
            { slug: 'oauth-fix', path: workerAuthPath },
            { slug: 'ui-polish', path: workerUiPath },
          ],
        },
        {
          workspace: { repo: 'other-app', path: otherPath },
          workers: [],
        },
      ]);

      await expect(localManager.resolveNavigationTarget('knack')).resolves.toBe(knackPath);
      await expect(localManager.resolveNavigationTarget('oauth-fix')).resolves.toBe(workerAuthPath);
      await expect(localManager.resolveNavigationTarget('oau')).resolves.toBe(workerAuthPath);
      await expect(localManager.resolveNavigationTarget('uip')).resolves.toBe(workerUiPath);
      await expect(localManager.resolveNavigationTarget('k')).rejects.toThrow(/Did you mean:.*knack/);
      await expect(localManager.resolveNavigationTarget('nonexistent')).rejects.toThrow(/No workspace or worker matching/);
    } finally {
      await fs.remove(tmpDir);
    }
  });
});