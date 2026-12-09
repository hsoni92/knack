import prettyjson from 'prettyjson';
import { printCliListPanel } from '../../common.js';
import {
  GIT_CREDENTIAL_LIST_COLUMNS,
  GIT_MAP_LIST_COLUMNS,
  gitCredentialTableRows,
  gitMapTableRows,
} from '../list-format.js';
import { promptSequenceAddCredential, getCredentialDetails, GitManager, GitMap, setOriginRemoteAuth, resolveGitMapAddInput, GIT_MAP_DEFAULT_BASE_BRANCH } from '../../managers/gitManager.js';

export function register(program) {
    // Git commands
    const gitCmd = program.command('git').description('Manage Git operations');
    gitCmd
        .command('list')
        .description('List all Git credentials')
        .action(async () => {
            const manager = new GitManager();
            const result = await manager.getAllCredentials();
            printCliListPanel({
                tag: 'git',
                title: 'Credentials',
                data: gitCredentialTableRows(result),
                columns: GIT_CREDENTIAL_LIST_COLUMNS,
                emptyMessage: 'No git credentials yet. Run: knack git add',
            });
        });

    gitCmd
        .command('add')
        .description('Add a new Git credential')
        .action(async () => {
            await promptSequenceAddCredential();
        });

    gitCmd
        .command('delete')
        .description('Delete a Git credential')
        .argument('[uuid]', 'UUID of the credential to delete')
        .action(async (uuid) => {
            const manager = new GitManager();
            const result = await manager.deleteCredential(uuid);
            console.log(result);
        });

    gitCmd
        .command('clone')
        .description('Clone a Git repository')
        .argument('[name]', 'Name of the credential')
        .argument('[repoAddress]', 'Repository address')
        .action(async (name, repoAddress) => {
            const result = await getCredentialDetails(name, repoAddress, 'command');
            console.log(result);
        });

    gitCmd
        .command('remote-auth')
        .description('Embed stored credential into origin remote URL after validation')
        .argument('<name>', 'Name of the credential')
        .action(async (name) => {
            await setOriginRemoteAuth(name);
        });

    // Git map commands
    gitCmd
        .command('map-list')
        .description('List all Git maps')
        .action(async () => {
            const manager = new GitMap();
            const result = await manager.list();
            printCliListPanel({
                tag: 'git',
                title: 'Git map',
                data: gitMapTableRows(result),
                columns: GIT_MAP_LIST_COLUMNS,
                emptyMessage: 'No git map entries yet. Run: knack git map-add',
            });
        });

    gitCmd
        .command('map-add')
        .description('Map Git repositories under a home-relative directory')
        .option('-d, --dir <directory>', 'Directory under $HOME (e.g. Projects/work)')
        .option('-c, --credential <name>', 'Git credential alias (from git list)')
        .option('--repo <url>', 'Repository URL (repeatable)', (value, acc) => {
            acc.push(value);
            return acc;
        }, [])
        .option(
            '--base <ref>',
            'Default base branch for workers in this map entry',
            GIT_MAP_DEFAULT_BASE_BRANCH
        )
        .action(async (opts) => {
            try {
                const payload = await resolveGitMapAddInput(opts);
                const manager = new GitMap();
                const result = await manager.add(payload);
                console.log(prettyjson.render(result));
            } catch (err) {
                console.error(err.message || err);
                process.exit(1);
            }
        });

    gitCmd
        .command('map-sync')
        .description('Sync mapped Git repositories')
        .option('--repo <name-or-url>', 'Sync only a specific mapped repo by repo name or full URL')
        .action(async (opts) => {
            const manager = new GitMap();
            const result = await manager.sync({ repo: opts.repo });
            console.log(prettyjson.render(result));
        });

    gitCmd
        .command('dry-run')
        .description('Print copy-pasteable git clone commands for all mapped repositories')
        .option('--repo <name-or-url>', 'Limit output to a specific mapped repo by repo name or full URL')
        .action(async (opts) => {
            const manager = new GitMap();
            await manager.dryRun({ repo: opts.repo });
        });
}
