import path from 'path';
import { execa } from 'execa';
import simpleGit from 'simple-git';
import { fonts, paths } from '../../common.js';
import { runBackupCli, runRestoreCli } from '../../utils/cli-backup-ui.js';
import { syncWithRemote, describeSyncResult, getSyncStatus } from '../../utils/backup-restore.js';
import { formatSyncStatusPanel } from '../../theme/knack-cli-panel.js';
import { runStatusInk } from '../../ui/StatusApp.js';

export function register(program) {
    program
        .command('status')
        .description('Show appliance sync state, remote backup history, and configuration')
        .option('--json', 'Print machine-readable JSON')
        .action(async (opts) => {
            try {
                const status = await getSyncStatus();
                if (opts.json) {
                    console.log(JSON.stringify(status, null, 2));
                    return;
                }
                if (process.stdout.isTTY) {
                    await runStatusInk(status, () => getSyncStatus());
                    return;
                }
                await new Promise((resolve) => process.stdout.write(formatSyncStatusPanel(status), resolve));
            } catch (err) {
                console.error(err?.message || err);
                process.exit(1);
            }
        });

    program
        .command('sync')
        .description('Pull a newer appliance backup when this machine has no unsynced local changes')
        .action(async () => {
            try {
                console.log(describeSyncResult(await syncWithRemote()));
            } catch (err) {
                console.error(err?.message || err);
                process.exit(1);
            }
        });

    program
        .command('backup')
        .description('Archive filesystem, encrypt, and push to backup repo (same as filesystem backup)')
        .option('-f, --force', 'Overwrite the remote backup even if it changed since this machine last synced')
        .action(async (opts) => {
            try {
                await runBackupCli({ force: opts.force });
            } catch (err) {
                console.error(err?.message || err);
                process.exit(1);
            }
        });

    program
        .command('restore')
        .description('Clone backup repo, decrypt, and extract to filesystem (same as filesystem restore)')
        .option('-d, --dir <path>', 'Target directory (default: filesystem)')
        .action(async (opts) => {
            try {
                const options = opts.dir ? { targetDir: opts.dir } : {};
                await runRestoreCli(options);
            } catch (err) {
                console.error(err?.message || err);
                process.exit(1);
            }
        });

    program
        .command('configure')
        .description('Open the Knack environment file (.env) in your editor')
        .action(async () => {
            const editor = process.env.VISUAL || process.env.EDITOR || 'vim';
            await execa(editor, [paths.env], { stdio: 'inherit' });
        });

    program
        .command('version')
        .description('Show Knack install build identity (banner and git HEAD)')
        .action(async () => {
            await execa('bash', [path.join(paths.base, 'shell/knack-version.sh')], {
                stdio: 'inherit',
                env: { ...process.env, RC_DIR: paths.base },
            });
        });

    program
        .command('update')
        .description('Update Knack from git, refresh dependencies, restore filesystem backup, validate configuration')
        .action(async () => {
            const result = await execa('node', [path.join(paths.base, 'js/tools/knack-update-run.js')], {
                stdio: 'inherit',
                env: { ...process.env, RC_DIR: paths.base },
                reject: false,
            });
            if (result.exitCode) {
                process.exit(result.exitCode);
            }
        });

    program
        .command('uninstall')
        .description(
            'Remove local Knack (~/.knack), shell knack() hook in .zshrc/.bashrc, and PATH shim (does not delete knack-appliance on GitHub)',
        )
        .option('-y, --yes', 'Skip confirmation prompt')
        .action(async (opts) => {
            const { runUninstall } = await import('../../utils/uninstall.js');
            const result = await runUninstall({ yes: Boolean(opts.yes) });
            if (result.cancelled) {
                process.exit(0);
            }
        });

    program
        .command('guide')
        .description('Open the Knack command manual in your browser (local server + fuzzy search)')
        .option('-p, --port <number>', 'Port (default: random free port)')
        .option('--no-open', 'Print URL only; do not launch a browser')
        .action(async (opts) => {
            try {
                const { runKnackGuide } = await import('../guide/run-guide.js');
                await runKnackGuide({
                    port: opts.port ? Number(opts.port) : undefined,
                    open: opts.open !== false,
                });
            } catch (err) {
                console.error(err?.message || err);
                process.exit(1);
            }
        });

    program
        .command('docs')
        .description('Open the Knack command manual in your browser (alias for guide)')
        .option('-p, --port <number>', 'Port (default: random free port)')
        .option('--no-open', 'Print URL only; do not launch a browser')
        .action(async (opts) => {
            try {
                const { runKnackGuide } = await import('../guide/run-guide.js');
                await runKnackGuide({
                    port: opts.port ? Number(opts.port) : undefined,
                    open: opts.open !== false,
                });
            } catch (err) {
                console.error(err?.message || err);
                process.exit(1);
            }
        });

    program
        .command('rollback')
        .description('List recent commits or check out a specific commit (detached HEAD)')
        .argument('[commit]', 'Commit ref to check out')
        .action(async (commit) => {
            const git = simpleGit({ baseDir: paths.base });
            if (!commit) {
                console.log('');
                console.log(fonts.text('  Rollback available versions:', 'CYAN'));
                console.log('');
                const log = await git.log({ maxCount: 10 });
                for (const item of log.all) {
                    console.log(`  ${item.hash.substring(0, 7)}     Build Date: ${item.date}`);
                }
                console.log('');
                console.log('');
                console.log(`  ${fonts.text('Use:', 'YELLOW')} knack rollback <commit-id from above list>\n`);
                return;
            }
            await git.checkout(commit);
            console.log(
                `Checked out ${commit} — open a new terminal or run source ~/.bashrc (or ~/.zshrc) to reload your shell.`
            );
        });
}
