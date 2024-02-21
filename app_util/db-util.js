const MongoConnect = require('./mongodb.js');
const {
    getFormattedTimestamp,
    tableRender,
    statusIcon,
    getRandomNumber,
    hash
} = require('./common.js');
const fs = require('fs');
const { get, isNil } = require('lodash');
const path = require('path');
const {
    push_file,
} = require('./artemis-util.js');
const {
    isContainerServiceUp,
    createContainer,
    getContainerStats,
    listContainers
} = require('./docker-util.js');

const columnsLayout = {
    columns: [
        {
            width: 30,
            alignment: 'left'
        },
        {
            width: 70,
            alignment: 'left'
        },
        {
            width: 14,
            alignment: 'left'
        },
        {
            width: 35,
            alignment: 'left'
        },
        {
            width: 20,
            alignment: 'left'
        },
        {
            width: 8,
            alignment: 'left'
        }
    ]
};

const currentDirectory = __dirname;
const config_filepath = path.join(currentDirectory, '../local-config.json');
let config = {};
try {
    config = require(config_filepath);
} catch {
    console.log(`config file not found. Path: ${config_filepath}`);
}


const listDatabases = async (silent = false) => {
    const tableData = [];
    const remoteMongoDBURIs = get(config, 'db.mongodb', []);
    let containersList = [];
    try {
        containersList = await listContainers();
    } catch (err) {
        containersList = [];
    }
    const localMongoDBs = containersList.filter(item => {
        return get(item, 'Image', '').startsWith('mongo:');
    });
    tableData.push([
        'Alias',
        'URI',
        'Status',
        'HashID'
    ]);
    localMongoDBs.forEach(item => {
        const uri = `mongodb://localhost:${get(item, 'Ports[0].PublicPort', '-')}`;
        const urihash = hash(uri);
        const alias = `${statusIcon(get(item, 'State', '-')=== 'running')} ${get(item, 'Names[0]', '-').replace('/', '')}`;
        tableData.push([
            alias,
            uri,
            `${get(item, 'Status', '-')}`,
            urihash
        ]);
    });
    remoteMongoDBURIs.forEach(item => {
        const alias = `${statusIcon(true)} ${item.split('@')[1]}`;
        tableData.push([
            alias,
            item,
            '-',
            hash(item)
        ]);
    });
    const dbMap = tableData.map(tableItem => {
        return {
            id: tableItem[3],
            alias: tableItem[0].split(' ')[1],
            uri: tableItem[1]
        }
    })
    dbMap.shift();
    if (!silent) {
        tableRender(tableData, columnsLayout, 'Nyx DB');
    }
    return dbMap;
}

const deploy_mongodb = async (port = null) => {
    const status = await isContainerServiceUp();
    if (!status) {
        return 'Container services are down or unaccessible.';
    }
    if (isNil(port)) {
        port = getRandomNumber(7001, 7999);
    }
    await createContainer({
        Image: 'mongo:4.4.23-rc0-focal',
        name: `icarus-mongo-${port}`,
        cleanup: true,
        start: true,
        HostConfig: {
            PortBindings: {
                '27017/tcp': [
                    {
                       HostPort: `${port}`
                    }
                ]
            }
        }
    });
    const stats = await getContainerStats(`icarus-mongo-${port}`);
    return stats;
}

const backupMongoDBFile = async (filenamePrefix = '', uri = null) => {
    if (!uri) {
        throw new Error(`Not a valid URI: ${null}`);
    }
    const filePath = path.join(
        currentDirectory,
        `../file_storage/temp/${filenamePrefix}mongodb-4.4.23-${getFormattedTimestamp()}.json`);
    const artemisMongodb = new MongoConnect('admin', '', uri);
    const jsonData = await artemisMongodb.backupData();
    await artemisMongodb.cleanup();
    const jsonString = JSON.stringify(jsonData, null, 2);
    try {
        await fs.promises.writeFile(filePath, jsonString);
        console.log('MongoDB instance locally backed up at:', filePath);
        const { destinationPath, alias } = await push_file(filePath.trim(), '');
        console.log('MongoDB backup pushed at:', `[${alias}] ${destinationPath}`);
    } catch (err) {
        console.error('Error while performing the backup. Info: ', err);
    }
}

const restoreMongoDBFromFile = async (filePath = null, uri = null) => {
    if (!filePath) {
        throw new Error('File path not defined. Restore aborted.');
    }
    if (!uri) {
        throw new Error('Mongodb URI not defined. Restore aborted.');
    }
    try {
        const jsonStringdata = await fs.promises.readFile(filePath, 'utf-8');
        const jsonData = JSON.parse(jsonStringdata);
        const container_stats = await deploy_mongodb(7114);
        const port = get(container_stats, 'Ports[0].PublicPort');
        if (!port) {
            throw new Error('Failed to instantiate mongodb container')
        }
        console.log(`Deployed mongodb container as: localhost:${port}`);
        console.log(`Establishing connection at: ${uri}`);
        const mdb = new MongoConnect('admin', '', uri);
        await mdb.restoreData(jsonData, true);
        console.log('MongoDB restored from:', filePath, 'to', uri);
        await mdb.cleanup();
    } catch (err) {
        console.error('Error writing JSON file:', err);
    }
}

module.exports = {
    restoreMongoDBFromFile,
    backupMongoDBFile,
    deploy_mongodb,
    listDatabases
};
