import prettyjson from 'prettyjson';
import { printCliListPanel } from '../../common.js';
import { HOST_LIST_COLUMNS, hostTableRows } from '../list-format.js';
import { promptSequenceAddHost, promptSequenceEditHost, promptSequenceDeleteHost, promptSequenceGetPortforwardCommand, promptSequenceGetLoginCommand, getConnectionDetails, HostManager } from '../../managers/hostManager.js';
import HostTransferManager, { promptSequenceSendFile } from '../../managers/hostTransferManager.js';
import { extractCliErrorMessage } from '../lib.js';

export function register(program) {
    // Host commands
    const hostCmd = program.command('host').description('Manage host operations');
    hostCmd
        .command('list')
        .description('List all hosts')
        .action(async () => {
            const manager = new HostManager();
            const result = await manager.getAllHosts();
            printCliListPanel({
                tag: 'host',
                title: 'Saved hosts',
                data: hostTableRows(result),
                columns: HOST_LIST_COLUMNS,
                emptyMessage: 'No hosts yet. Run: knack host add',
            });
        });

    hostCmd
        .command('add')
        .description('Add a new host')
        .action(async () => {
            await promptSequenceAddHost();
        });

    hostCmd
        .command('edit')
        .description('Edit an existing host')
        .action(async () => {
            await promptSequenceEditHost();
        });

    hostCmd
        .command('delete')
        .description('Delete a host')
        .argument('[uuid]', 'UUID of the host to delete')
        .action(async (uuid) => {
            if (!uuid) {
                await promptSequenceDeleteHost();
                return;
            }
            const manager = new HostManager();
            const result = await manager.deleteHost(uuid);
            console.log(prettyjson.render(result));
        });

    hostCmd
        .command('get')
        .description('Get host connection details')
        .argument('[name]', 'Name of the host')
        .action(async (name) => {
            const result = await getConnectionDetails(name);
            console.log(prettyjson.render(result));
        });

    hostCmd
        .command('login')
        .description('Login to a host via SSH')
        .argument('[name]', 'Name of the host (interactive picker when omitted)')
        .action(async (name) => {
            const result = await promptSequenceGetLoginCommand(name);
            console.log(result);
        });

    hostCmd
        .command('portforward')
        .description('Get SSH command for a saved host portforward profile')
        .argument('[name]', 'Name of the host')
        .argument('[profile]', 'Portforward profile name')
        .action(async (name, profile) => {
            const result = await promptSequenceGetPortforwardCommand(name, profile);
            console.log(result);
        });

    hostCmd
        .command('send')
        .description('Upload a local file to a host over SFTP (interactive when host or file is omitted)')
        .argument('[name]', 'Host alias, or a lone local file path when sending interactively')
        .argument('[localPath]', 'Path to local file')
        .argument('[remotePath]', 'Remote destination path (defaults to remote home basename)')
        .action(async (name, localPath, remotePath) => {
            try {
                const hasHostAndFile = Boolean(String(name || '').trim() && String(localPath || '').trim());
                const result = hasHostAndFile
                    ? await new HostTransferManager().uploadFile(name, localPath, remotePath)
                    : await promptSequenceSendFile(name, localPath, remotePath);
                console.log(prettyjson.render(result));
            } catch (err) {
                console.log(prettyjson.render({
                    success: false,
                    error: extractCliErrorMessage(err)
                }));
                process.exit(1);
            }
        });
}
