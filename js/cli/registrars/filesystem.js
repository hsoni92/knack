import prettyjson from 'prettyjson';
import { confirm } from '@inquirer/prompts';
import { cleanupLargestFiles, displayAtlasTree } from '../../tools/fs-atlas.js';
import { backup, restore } from '../../utils/backup-restore.js';

const promptContext = { output: process.stderr };

export function register(program) {
    const fsAtlasCmd = program.command('fs-atlas').description('Manage file system tree');
    fsAtlasCmd
        .command('tree')
        .description('Display file system tree')
        .argument('[path]', 'Path to build the file system atlas')
        .option('--cleanup [count]', 'Delete the largest files (default 5). Put the path before this flag.')
        .option('-y, --yes', 'Skip the cleanup confirmation prompt')
        .action(async (pathArg, opts) => {
            try {
                const basePath = pathArg || '.';
                if (opts.cleanup !== undefined) {
                    await cleanupLargestFiles(basePath, {
                        limit: opts.cleanup,
                        yes: opts.yes,
                        confirm: async (files, freedLabel) => confirm({
                            message: `Delete ${files.length} largest file(s) (${freedLabel})?`,
                            default: false,
                        }, promptContext),
                    });
                    return;
                }
                await displayAtlasTree(basePath);
            } catch (err) {
                console.error(err.message || err);
                process.exit(1);
            }
        });

    // Backup-restore commands
    const backupRestoreCmd = program.command('filesystem').description('Backup or restore filesystem to GitHub');
    backupRestoreCmd
        .command('backup')
        .description('Archive filesystem, encrypt, and push to backup repo')
        .option('-f, --force', 'Overwrite the remote backup even if it changed since this machine last synced')
        .action(async (opts) => {
            const result = await backup({ force: opts.force });
            console.log(prettyjson.render(result));
        });
    backupRestoreCmd
        .command('restore')
        .description('Clone backup repo, decrypt, and extract to filesystem')
        .option('-d, --dir <path>', 'Target directory (default: filesystem)')
        .action(async (opts) => {
            const options = opts.dir ? { targetDir: opts.dir } : {};
            const result = await restore(options);
            console.log(prettyjson.render(result));
        });
}
