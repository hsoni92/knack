import path from 'path';
import { execa } from 'execa';
import simpleGit from 'simple-git';
import { fonts, paths } from '../../common.js';
import { runBackupCli, runRestoreCli } from '../../utils/cli-backup-ui.js';
import { injectCursorSkills } from '../../utils/inject-cursor-skills.js';

export function register(program) {
    program
        .command('inject-cursor-skills')
        .description(
            'Mirror Cursor skills from filesystem/datastore/cursor-skills into ~/.cursor/skills (removes stale dirs)'
        )
        .action(async () => {
            const { createCliWorkflow } = await import('../../theme/knack-cli-workflow.js');
            const { formatCliPanel } = await import('../../theme/knack-cli-panel.js');
            const wf = createCliWorkflow();
            try {
                await wf.printLogo();
                wf.printHeader({
                    tag: 'skills',
                    title: 'Cursor skills',
                    subtitle: 'Mirror datastore/cursor-skills → ~/.cursor/skills',
                });
                const { destDir, injected, removed } = await wf.run('Syncing skills', () =>
                    injectCursorSkills(),
                );
                const bullets = [
                    ...injected.map((name) => ({ tone: 'ok', text: `Added ${name}` })),
                    ...removed.map((name) => ({ tone: 'muted', text: `Removed stale ${name}` })),
                ];
                wf.printSummary(
                    formatCliPanel({
                        tag: 'skills',
                        title: 'Sync complete',
                        subtitle: destDir,
                        bullets: bullets.length ? bullets : [{ tone: 'muted', text: 'No changes' }],
                    }),
                );
            } catch (err) {
                console.error(`inject-cursor-skills: ${err.message || err}`);
                process.exit(1);
            }
        });

    program
        .command('backup')
        .description('Archive filesystem, encrypt, and push to backup repo (same as filesystem backup)')
        .action(async () => {
            try {
                await runBackupCli();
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
        .command('docs')
        .description('Knack web UI was removed; CLI-only install')
        .action(() => {
            console.log(
                `${fonts.text('Knack docs UI', 'CYAN')} is no longer bundled. Use ${fonts.text('knack --help', 'YELLOW')} and per-command --help.`
            );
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
