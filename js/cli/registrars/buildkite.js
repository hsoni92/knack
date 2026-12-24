import { BuildkiteManager } from '../../managers/buildkiteManager.js';

export function register(program) {
    const bkCmd = program
        .command('buildkite')
        .description('Setup and manage a Buildkite agent on this machine');

    bkCmd
        .command('setup')
        .description('Install, configure, and start buildkite-agent with a token')
        .option('-t, --token <token>', 'Buildkite agent token (or set BUILDKITE_AGENT_TOKEN)')
        .option('--tags <tags>', 'Comma-separated agent tags (e.g. "queue=default,os=linux")')
        .option('--name <name>', 'Agent name override')
        .action(async (opts) => {
            const manager = new BuildkiteManager();
            await manager.setup(opts);
        });

    bkCmd
        .command('status')
        .description('Show buildkite-agent service status')
        .action(async () => {
            const manager = new BuildkiteManager();
            await manager.status();
        });

    for (const action of ['start', 'stop', 'restart']) {
        bkCmd
            .command(action)
            .description(`${action.charAt(0).toUpperCase() + action.slice(1)} the buildkite-agent service`)
            .action(async () => {
                const manager = new BuildkiteManager();
                await manager.service(action);
            });
    }

    bkCmd
        .command('uninstall')
        .description('Stop and uninstall buildkite-agent')
        .action(async () => {
            const manager = new BuildkiteManager();
            await manager.uninstall();
        });
}
