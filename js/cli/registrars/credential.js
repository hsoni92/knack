import prettyjson from 'prettyjson';
import { credential } from '../../managers/credentialManager.js';

export function register(program) {
    // Credential commands
    const credentialCmd = program.command('credential').description('Manage service credentials');
    credentialCmd
        .command('list')
        .description('List all service credentials')
        .action(async () => {
            const result = await credential.getAll();
            console.log(prettyjson.render(result));
        });

    credentialCmd
        .command('add')
        .description('Add a service credential')
        .requiredOption('-s, --service <service>', 'Service name (e.g., github, aws)')
        .requiredOption('-n, --name <name>', 'Alias name')
        .option('-u, --username <username>', 'Username')
        .option('-t, --token <token>', 'Token')
        .option('-p, --password <password>', 'Password')
        .option('-x, --secret <secret>', 'Secret')
        .action(async (opts) => {
            if (!opts.token && !opts.password && !opts.secret) {
                console.log('At least one secret value is required: --token, --password, or --secret');
                return;
            }
            const result = await credential.add(opts);
            console.log(prettyjson.render(result));
        });

    credentialCmd
        .command('delete')
        .description('Delete a service credential')
        .argument('<id>', 'ID of the credential to delete')
        .action(async (id) => {
            const result = await credential.delete(id);
            console.log(prettyjson.render(result));
        });

    credentialCmd
        .command('remove')
        .description('Alias for delete')
        .argument('<id>', 'ID of the credential to remove')
        .action(async (id) => {
            const result = await credential.delete(id);
            console.log(prettyjson.render(result));
        });
}
