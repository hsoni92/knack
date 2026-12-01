import prettyjson from 'prettyjson';
import { tableRender } from '../../common.js';
import Tunnel from '../../tunnel/tunnel.js';

export function register(program) {
    // Tunnel commands
    const tunnelCmd = program.command('tunnel').description('Manage tunnel operations');
    tunnelCmd
        .command('start')
        .description('Start a tunnel')
        .argument('<port>', 'Port to start the tunnel on')
        .action(async (port) => {
            const tunnel = new Tunnel();
            const result = await tunnel.start(port);
            console.log(prettyjson.render(result));
        });

    tunnelCmd
        .command('stop')
        .description('Stop a tunnel')
        .argument('<port>', 'Port to stop the tunnel on')
        .action(async (port) => {
            const tunnel = new Tunnel();
            const result = await tunnel.stop(port);
            console.log(prettyjson.render(result));
        });

    tunnelCmd
        .command('list')
        .description('List all tunnels')
        .action(async () => {
            const tunnel = new Tunnel();
            const result = await tunnel.list(true);
            tableRender(result, 'Tunnel', {
                columns: [
                    { width: 5, alignment: 'left' },
                    { width: 20, alignment: 'left' },
                    { width: 10, alignment: 'left' },
                    { width: 100, alignment: 'left' },
                    { width: 20, alignment: 'left' },
                ]
            });
        });

    tunnelCmd
        .command('delete')
        .description('Delete a tunnel (stop + remove)')
        .argument('<port>', 'Port of the tunnel to delete')
        .action(async (port) => {
            const tunnel = new Tunnel();
            const result = await tunnel.delete(port);
            console.log(prettyjson.render(result));
        });
}
