import { isHostReachable, fonts } from './common.js';
import promptSync from 'prompt-sync';
import prettyjson from 'prettyjson';
const prompt = promptSync();
import { genAI } from './firebase.js';
import { promptSequenceAddHost, getConnectionDetails, HostManager } from './hostmanager.js';
import { promptSequenceAddCredential, getCredentialDetails, GitManager } from './gitManager.js';
import DiscordBot, { ID } from './discord.js';
import artemis from './artemis/index.js';
const TEXT_INTERNET_ALERT = `${fonts.text('Artemis is offline.', 'RED')} Please check your internet connection.`;

(async function arg_parser() {
    const internetConnected = await isHostReachable();
    if (!internetConnected) {
        console.log(TEXT_INTERNET_ALERT);
        return;
    }
    const largs = process.argv.slice(2);
    const nargs = largs.length;
    const valid_inputs = [
        'get',
        'list',
        'push',
        'share',
        'pull',
        'status',
        'search',
        'db.list',
        'db.backup',
        'db.restore',
        'db.deploy',
        'host.add',
        'jarvis',
    ];
    const interactive_inputs = [
        'host.add'
    ];

    const validInputStr = valid_inputs.join("\n");

    if (nargs === 0) {
        console.log(`No command given.\n\nTAvailable Commands:\n\n${validInputStr}\n\n`);
        return;
    };

    let command = largs[0];
    largs.shift();
    let params = largs;

    const funcMap = {
        'artemis.exec': async () => {
            const result = await artemis.exec(params);
            console.log(prettyjson.render(result));
        },
        'artemis.download': async () => {
            const fileId = params[0] || '';
            const result = await artemis.download(fileId);
            console.log(prettyjson.render(result));
        },
        'artemis.upload': async () => {
            const fileId = params[0] || '';
            const result = await artemis.upload(fileId);
            console.log(prettyjson.render(result));
        },
        'artemis.relationships': async () => {
            const result = await artemis.relationships();
            console.log(prettyjson.render(result));
        },
        'artemis.start': () => artemis.start(),
        'artemis.status': async () => {
            const result = await artemis.status();
            console.log(prettyjson.render(result));
        },
        'artemis.reconfig': async () => {
            const result = await artemis.reconfig();
            console.log(prettyjson.render(result));
        },
        'artemis.files': async () => {
            const result = await artemis.listFiles();
            console.log(prettyjson.render(result));
        },
        'artemis.search': async () => {
            const query = params[0] || "";
            const pathId = params[1] || null;
            const result = await artemis.search(query);
            console.log(prettyjson.render(result));
        },
        'git.list': async () => {
            const manager = new GitManager();
            const result = await manager.getAllCredentials();
            console.log(result);
        },
        'git.add': async () => {
            await promptSequenceAddCredential();
        },
        'git.delete': async () => {
            const uuid = params[0] || '';
            const manager = new GitManager();
            const result = await manager.deleteCredential(uuid);
            console.log(result);
        },
        'git.clone': async () => {
            const name = params[0] || '';
            const repoAddress = params[1] || '';
            const result = await getCredentialDetails(name, repoAddress, 'command');
            console.log(result);
        },
        'host.list': async () => {
            const manager = new HostManager();
            const result = await manager.getAllHosts();
            console.log(result);
        },
        'host.add': async () => {
            await promptSequenceAddHost();
        },
        'host.delete': async () => {
            const uuid = params[0] || '';
            const manager = new HostManager();
            const result = await manager.deleteHost(uuid);
            console.log(result);
        },
        'host.get': async () => {
            const name = params[0] || '';
            const result = await getConnectionDetails(name);
            console.log(result);
        },
        'host.login': async () => {
            const name = params[0] || '';
            const result = await getConnectionDetails(name, 'command-ssh');
            console.log(result);
        },
        // TODO: Add scp
        'host.portforward': async () => {
            const name = params[0] || '';
            const environment = params[1] || '';
            const result = await getConnectionDetails(name, `command-portforwarding-${environment}`);
            console.log(result);
        },
        'discord.send': async () => {
            const dbot = new DiscordBot();
            await dbot.start();
            const content = params.join(' ') || '';
            await dbot.sendMessage(ID.CHANNEL.DEV_GENERAL, content);
        },
        'discord.read': async () => {
            const dbot = new DiscordBot();
            await dbot.start();
            const messages = await dbot.fetchAllMessages(ID.CHANNEL.DEV_GENERAL, true);
            console.log(prettyjson.render(messages));
        },
        jarvis: async () => {
            const query = prompt('Prompt: ');
            await genAI(query);
        }
    }
    try {
        await funcMap[command]();
        process.exit(0);
    } catch (error) {
        console.error(`Command: '${command}' is not supported.`);
        console.error(`Error: ${error}`);
    }

})();
