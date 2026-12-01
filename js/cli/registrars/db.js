import { protectDatabases, unprotectDatabases } from '../../utils/dataManager.js';

export function register(program) {
    const dataManagerCmd = program.command('db').description('Manage database operations');
    dataManagerCmd
        .command('protect')
        .description('Protect sensitive data in databases')
        .action(async () => {
            protectDatabases();
        });

    dataManagerCmd
        .command('unprotect')
        .description('Unprotect sensitive data in databases')
        .action(async () => {
            unprotectDatabases();
        });
}