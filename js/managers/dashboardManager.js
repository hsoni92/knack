import fs from 'fs-extra';
import path from 'path';
import os from 'os';
import simpleGit from 'simple-git';
import { execa } from 'execa';
import { GitMap, GitManager, gitMapRepoUrl } from './gitManager.js';
import { HostManager } from './hostManager.js';
import { CredentialManager } from './credentialManager.js';
import { WorkspaceManager, repoNameFromUrl } from './workspaceManager.js';
import Tunnel from '../tunnel/tunnel.js';
import { paths, envJson, isHostReachable } from '../common.js';

export const DASHBOARD_FILENAME = 'dashboard.json';

export function dashboardFilePath() {
  return path.join(paths.jsondb, DASHBOARD_FILENAME);
}

async function installGitHead() {
  try {
    const git = simpleGit({ baseDir: paths.base });
    if (!(await git.checkIsRepo())) return null;
    const log = await git.log({ maxCount: 1 });
    const head = log.latest;
    return head ? { hash: head.hash, date: head.date, message: head.message } : null;
  } catch {
    return null;
  }
}

async function toolVersions() {
  const row = { node: process.version };
  try {
    const { stdout } = await execa('pnpm', ['--version'], { reject: false });
    row.pnpm = stdout?.trim() || null;
  } catch {
    row.pnpm = null;
  }
  try {
    const { stdout } = await execa('uv', ['--version'], { reject: false });
    row.uv = stdout?.trim() || null;
  } catch {
    row.uv = null;
  }
  return row;
}

/**
 * Walk git-map repos on disk and summarize branch/dirty/ahead/behind.
 */
export async function collectGitMapSweep({ fetch = false } = {}) {
  const gitMap = new GitMap();
  const items = await gitMap.list();
  const repos = [];
  const summary = { total: 0, dirty: 0, ahead: 0, behind: 0, missing: 0, clean: 0 };

  for (const item of items) {
    const dir = String(item.directory ?? '').trim().replace(/^\/+/, '');
    for (const raw of item.repositories ?? []) {
      const repoName = repoNameFromUrl(gitMapRepoUrl(raw));
      const repoPath = path.join(os.homedir(), dir, repoName);
      summary.total += 1;

      if (!(await fs.pathExists(path.join(repoPath, '.git')))) {
        summary.missing += 1;
        repos.push({ repoName, path: repoPath, status: 'missing' });
        continue;
      }

      const git = simpleGit(repoPath);
      if (fetch) {
        try {
          await git.fetch();
        } catch {
          /* offline or auth */
        }
      }

      let status;
      try {
        status = await git.status();
      } catch (err) {
        repos.push({
          repoName,
          path: repoPath,
          status: 'error',
          error: err.message || String(err),
        });
        continue;
      }

      const dirty = status.files.length > 0;
      const ahead = status.ahead ?? 0;
      const behind = status.behind ?? 0;
      const row = {
        repoName,
        path: repoPath,
        branch: status.current,
        dirty,
        ahead,
        behind,
      };
      repos.push(row);

      if (dirty) summary.dirty += 1;
      if (ahead > 0) summary.ahead += 1;
      if (behind > 0) summary.behind += 1;
      if (!dirty && ahead === 0 && behind === 0) summary.clean += 1;
    }
  }

  return { summary, repos };
}

export async function buildDashboardSnapshot({ fetch = false, checkInternet = true } = {}) {
  await fs.ensureDir(paths.jsondb);

  const gitMap = new GitMap();
  const gitManager = new GitManager();
  const hostManager = new HostManager();
  const credentialManager = new CredentialManager();
  const workspaceManager = new WorkspaceManager();
  const tunnel = new Tunnel();

  const mapEntries = await gitMap.list();
  const mapRepoCount = mapEntries.reduce(
    (n, item) => n + (item.repositories?.length ?? 0),
    0,
  );

  const workspaces = await workspaceManager.list();
  const workerTotal = workspaces.reduce((n, w) => n + (w.workers ?? 0), 0);
  const tunnels = await tunnel.list(false);
  const tunnelsOnline = tunnels.filter((t) => t.pm2_env?.status === 'online').length;

  const sweep = await collectGitMapSweep({ fetch });

  let internet = null;
  if (checkInternet) {
    try {
      internet = await isHostReachable();
    } catch {
      internet = false;
    }
  }

  const backupConfigured = Boolean(
    envJson.BACKUP_TOKEN && envJson.BACKUP_ENC_KEY && envJson.USERNAME,
  );

  let lastKitRuns = {};
  try {
    const existing = await readDashboard();
    lastKitRuns = existing?.kits?.lastRun ?? {};
  } catch {
    lastKitRuns = {};
  }

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    install: {
      base: paths.base,
      head: await installGitHead(),
      tools: await toolVersions(),
    },
    backup: {
      configured: backupConfigured,
      repo: envJson.BACKUP_REPO || null,
      username: envJson.USERNAME || null,
    },
    gitMap: {
      entries: mapEntries.length,
      repositories: mapRepoCount,
      gitCredentials: (await gitManager.getAllCredentials()).length,
      sweep: sweep.summary,
    },
    repositories: sweep.repos,
    hosts: {
      count: (await hostManager.getAllHosts()).length,
    },
    credentials: {
      count: (await credentialManager.getAll()).length,
    },
    tunnels: {
      total: tunnels.length,
      online: tunnelsOnline,
    },
    workspaces: {
      initialized: workspaces.length,
      workers: workerTotal,
    },
    network: {
      internet,
    },
    kits: {
      lastRun: lastKitRuns,
    },
  };
}

export async function writeDashboard(snapshot) {
  const file = dashboardFilePath();
  await fs.ensureDir(path.dirname(file));
  await fs.writeJson(file, snapshot, { spaces: 2 });
  return { path: file, snapshot };
}

export async function readDashboard() {
  const file = dashboardFilePath();
  if (!(await fs.pathExists(file))) {
    return null;
  }
  return fs.readJson(file);
}

export async function refreshDashboard(options = {}) {
  const snapshot = await buildDashboardSnapshot(options);
  await writeDashboard(snapshot);
  return snapshot;
}

export async function recordKitRun(name, result) {
  const file = dashboardFilePath();
  let dashboard = (await readDashboard()) || { schemaVersion: 1, kits: { lastRun: {} } };
  if (!dashboard.kits) dashboard.kits = { lastRun: {} };
  if (!dashboard.kits.lastRun) dashboard.kits.lastRun = {};
  dashboard.kits.lastRun[name] = {
    at: new Date().toISOString(),
    success: Boolean(result?.success),
    steps: result?.steps?.length ?? 0,
    failedStep: result?.failedStep ?? null,
  };
  dashboard.generatedAt = dashboard.generatedAt || new Date().toISOString();
  await fs.writeJson(file, dashboard, { spaces: 2 });
  return dashboard.kits.lastRun[name];
}