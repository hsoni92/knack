const { isHostReachable, fonts, getRandomNumber } = require('./common.js');
const path = require('path');
const uuid4 = require('uuid4');
const prompt = require('prompt-sync')();
const { get, isNil } = require('lodash');
const {
    genAI,
} = require('./firebase.js');
const {
    push_file,
    cluster_data,
    cluster_status,
    node_data,
    search,
    shareLink,
    downloadFile,
    param_validation
} = require('./artemis-util.js');
const {
    backupMongoDBFile,
    restoreMongoDBFromFile,
    listDatabases,
    deploy_mongodb
} = require('./db-util.js');
const TEXT_INTERNET_ALERT = `${fonts.text('Artemis is offline.', 'RED')} Please check your internet connection.`;
const currentDirectory = __dirname;

(async function arg_parser() {
    let pathPattern = '';
    let pullPathId = '';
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
        'jarvis',
    ];

    const validInputStr = valid_inputs.join("\n");

    if (nargs === 0) {
        console.log(`No command given.\n\nTAvailable Commands:\n\n${validInputStr}\n\n`);
        return;
    };

    command = largs[0];
    largs.shift();
    params = largs;

    const funcMap = {
        get: async () => {
            const nodeName = params[0] || "";
            param_validation([nodeName], ["Node Name"]);
            await node_data(nodeName);
        },
        list: async () => {
            await cluster_data();
        },
        push: async () => {
            // Example: /home/xyz.zip /BUILD atlas_0908
            const localPath = params[0] || "";
            const remotePath = params[1] || "";
            const node = params[2] || "";
            param_validation([localPath], ["Local Path"]);
            await push_file(localPath.trim(), remotePath.trim(), node.trim());
        },
        share: async () => {
            pathPattern = params[0] || "";
            pullPathId = params[1] || null;
            param_validation([pathPattern], ["Query"]);
            await shareLink(pathPattern, pullPathId);
        },
        pull: async () => {
            pathPattern = params[0] || "";
            pullPathId = params[1] || null;
            param_validation([pathPattern], ["Query"]);
            await downloadFile(pathPattern, pullPathId);
        },
        status: () => {
            cluster_status();
        },
        search: async () => {
            const query = params[0] || "";
            const pathId = params[1] || null;
            param_validation([query], ["Query"]);
            await search(query, pathId);
        },
        'db.deploy': async = async () => {
            const result = await deploy_mongodb();
            console.log(result);
        },
        'db.backup': async () => {
            const dbmap = await listDatabases();
            const aliasAnswer = prompt('Choose DB from above. Alias? ');
            const dbSpec = dbmap.find(item => {
                return get(item, 'alias') === aliasAnswer;
            });
            if (isNil(dbSpec)) {
                throw new Error('Alias not found');
            }
            await backupMongoDBFile(`${aliasAnswer}-`, dbSpec.uri);
        },
        'db.restore': async () => {
            const query = 'mongodb-';
            await search(query);
            const idx = prompt('Choose backup by ID from above: ');
            if (idx === '') {
                throw new Error('Backup ID not specified. Aborting Restore.');
            }
            await listDatabases();
            const uri = prompt('Choose a URI from above: ');
            if (uri === '') {
                throw new Error('URI not specified. Aborting Restore.');
            }
            const tempid = uuid4();
            const savePath = path.join(
                currentDirectory,
                `../file_storage/temp/temp-${tempid}.json`);
            await downloadFile(query, idx, savePath);
            await restoreMongoDBFromFile(savePath, uri);
        },
        'db.list': async () => {
            await listDatabases();
        },
        jarvis: async () => {
            const query = prompt('Prompt: ');
            await genAI(query);
        }
    }
    try {
        funcMap[command]();
    } catch (error) {
        console.error(`Command: '${command}' is not supported.`);
    }

})();
