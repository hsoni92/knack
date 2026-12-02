#!/usr/bin/env node
/**
 * Branded knack update (replaces inline bash progress output).
 */
import path from 'path';
import { execa } from 'execa';
import simpleGit from 'simple-git';
import { createCliWorkflow } from '../theme/knack-cli-workflow.js';
import { formatErrorPanel, formatUpdatePanel } from '../theme/knack-cli-panel.js';
import { envJson, paths } from '../common.js';
import {
  backupRestoreErrorHints,
  describeBackupRestoreError,
} from '../utils/backup-restore.js';
import { restoreWithWorkflow } from '../utils/cli-backup-ui.js';

const OS_NAME = process.platform === 'darwin' ? 'Mac OS' : 'Linux';

function backupEnvConfigured() {
  return Boolean(
    envJson.BACKUP_ENC_KEY &&
      envJson.BACKUP_TOKEN &&
      envJson.USERNAME &&
      envJson.BACKUP_REPO,
  );
}

async function shEnsureDeps() {
  await execa('sh', [path.join(paths.base, 'install/js-py-dependency-checks.sh')], {
    env: { ...process.env, RC_DIR: paths.base, JS_PY_DEPS_QUIET: '1' },
    stdio: 'inherit',
  });
}

async function bashSystemDeps() {
  const script = `
    source "${path.join(paths.base, 'install/dependency-checks.sh')}"
    if declare -f ensure_system_dependencies >/dev/null 2>&1; then
      ensure_system_dependencies
    fi
  `;
  await execa('bash', ['-c', script], {
    env: { ...process.env, RC_DIR: paths.base },
    stdio: 'inherit',
  });
}

async function validateConfig() {
  await execa('node', [path.join(paths.base, 'js/configuration-util.js'), 'validate', '--quiet'], {
    cwd: paths.base,
    stdio: 'pipe',
  });
}

/** dependencies-missing returns 0 when all OK, 1 when something is missing. */
async function dependenciesMissing() {
  const script = `
    source "${path.join(paths.base, 'install/dependency-checks.sh')}"
    dependencies-missing
  `;
  const { exitCode } = await execa('bash', ['-c', script], {
    env: { ...process.env, RC_DIR: paths.base },
    reject: false,
  });
  return exitCode !== 0;
}

async function formatMissingDependencyReport() {
  const script = `
    source "${path.join(paths.base, 'install/dependency-checks.sh')}"
    check-dependencies
  `;
  const { stdout } = await execa('bash', ['-c', script], {
    env: { ...process.env, RC_DIR: paths.base },
    reject: false,
  });
  const hints = [];
  for (const line of stdout.split('\n')) {
    const t = line.trim();
    if (t.startsWith('- ')) hints.push(t.slice(2));
  }
  if (!hints.length && stdout.trim()) {
    hints.push(stdout.trim().split('\n')[0]);
  }
  if (!hints.length) {
    hints.push('Run: source install/dependency-checks.sh && check-dependencies');
  }
  return hints;
}

async function main() {
  const wf = createCliWorkflow();
  const git = simpleGit({ baseDir: paths.base });

  await wf.printLogo();
  wf.printHeader({
    tag: 'update',
    title: 'Syncing Knack install',
    subtitle: 'git · dependencies · filesystem restore · validate',
  });

  const branchSummary = await git.revparse(['--abbrev-ref', 'HEAD']).catch(() => 'main');
  const branch = branchSummary.trim() || 'main';

  const dirty = await git.raw(['status', '--porcelain', '--untracked-files=no']);
  if (dirty.trim()) {
    wf.printSummary(
      formatErrorPanel({
        tag: 'update',
        title: 'Update blocked',
        message: 'Local changes detected in the install clone.',
        hints: [
          'Commit, stash, or discard tracked edits before updating.',
          'update runs git reset --hard origin/<branch> and will destroy uncommitted work.',
        ],
      }),
    );
    process.stderr.write(`${dirty}\n`);
    process.exit(1);
  }

  await wf.run('Checking out latest branch', () =>
    git.checkout(branch).then(() => git.fetch('origin')),
  );

  const resetSummary = await wf.run('Resetting to origin', async () => {
    await git.reset(['--hard', `origin/${branch}`]);
    const short = await git.revparse(['--short', 'HEAD']);
    return { short: short.trim() };
  }, (r) => r?.short);

  await wf.run('Refreshing system dependencies', () => bashSystemDeps());
  await wf.run('Refreshing JS and Python dependencies', () => shEnsureDeps());

  let fsState = 'skipped';
  if (backupEnvConfigured()) {
    try {
      await restoreWithWorkflow(wf);
      fsState = 'restored';
    } catch (err) {
      wf.printSummary(
        formatErrorPanel({
          tag: 'update',
          title: 'Filesystem restore failed',
          message: describeBackupRestoreError(err),
          hints: backupRestoreErrorHints(err),
        }),
      );
      process.exit(1);
    }
  } else {
    wf.skip('Restoring filesystem from backup', 'backup env not configured');
  }

  await wf.run('Validating configuration', () => validateConfig());

  const missing = await dependenciesMissing();
  if (missing) {
    const hints = await formatMissingDependencyReport();
    wf.printSummary(
      formatErrorPanel({
        tag: 'update',
        title: 'Dependencies missing',
        message: 'One or more system tools are not installed.',
        hints,
      }),
    );
    process.exit(1);
  }

  const build = resetSummary?.short || (await git.revparse(['--short', 'HEAD'])).trim();
  const log = await git.log({ maxCount: 1 });
  const when = log.latest?.date
    ? new Date(log.latest.date).toLocaleString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';
  const authUser = envJson.USERNAME || (await git.getConfig('user.name'))?.value || '';

  wf.printSummary(
    formatUpdatePanel({
      branch,
      osName: OS_NAME,
      userName: authUser,
      build,
      when: when || '',
      fsState,
    }),
  );
}

main().catch((err) => {
  const wf = createCliWorkflow();
  wf.printSummary(
    formatErrorPanel({
      tag: 'update',
      title: 'Update failed',
      message: err?.message || String(err),
    }),
  );
  process.exit(1);
});