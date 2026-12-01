import { Command } from 'commander';
import { isHostReachable } from './common.js';
import {
    TEXT_INTERNET_ALERT,
    shouldSkipInternetCheck,
    needsFullRegistrarTree,
    loadRegistrarForCommand,
    loadAllRegistrars,
    normalizeWorkspaceArgv,
    extractCliErrorMessage,
} from './cli/lib.js';

(async function setupCLI() {
    const program = new Command();

    program
        .name('knack')
        .description('Knack CLI: install maintenance, tunnels, databases, hosts, Git, credentials, and more')
        .version('1.0.0')
        .hook('preAction', async () => {
            if (shouldSkipInternetCheck()) {
                return;
            }
            const internetConnected = await isHostReachable();
            if (!internetConnected) {
                console.log(TEXT_INTERNET_ALERT);
                process.exit(1);
            }
        });

    const first = process.argv[2];
    if (needsFullRegistrarTree()) {
        await loadAllRegistrars(program);
    } else {
        const loaded = await loadRegistrarForCommand(program, first);
        if (!loaded) {
            await loadAllRegistrars(program);
        }
    }

    try {
        await program.parseAsync(normalizeWorkspaceArgv(process.argv));
        process.exit(0);
    } catch (error) {
        console.error(extractCliErrorMessage(error));
        process.exit(1);
    }
})();
