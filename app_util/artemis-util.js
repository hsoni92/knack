const hyperlinker = require('hyperlinker');
const path = require('path');
const _ = require('lodash');
const MongoConnect = require('./mongodb.js');
const artemisMongodb = new MongoConnect('hsoni', 'artemis_cluster');
const gapisMongodb = new MongoConnect('hsoni', 'google_apis_keys');

const {
    fonts,
    tableRender,
    getReadableFileSize,
    isHostReachable,
    cacheResponse,
    retrieveCacheResponse
} = require('./common.js');
const {
    uploadFile,
    getFileLink,
    transformID,
    getAccount,
    searchFile
} = require('./dropbox.js');
const {
    GDrive
} = require('./google-api.js');

const SYMBOL_DOT = '\u2022';
const TEXT_INTERNET_ALERT = `${fonts.text('Artemis is offline.', 'RED')} Please check your internet connection.`;

function statusIcon(isReachable) {
    return isReachable
        ? `${fonts.text(SYMBOL_DOT, 'GREEN')}`
        : `${fonts.text(SYMBOL_DOT, 'RED')}`;
}

const columnsLayout = {
    columns: [
        {
            width: 20,
            alignment: 'left'
        },
        {
            width: 7,
            alignment: 'left'
        },
        {
            width: 70,
            alignment: 'left'
        },
        {
            width: 10,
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

function param_validation(paramArray, inpusExpectedArray) {
    let error = false;
    const expectedStr = inpusExpectedArray.join(', ');
    const nonEmptyParams = [];
    paramArray.forEach(param => {
        if (param !== "") {
            nonEmptyParams.push(paramArray);
        }
    });
    let providedStr = nonEmptyParams.join(', ');
    providedStr = (providedStr === "") ? "None" : providedStr;

    if (nonEmptyParams.length !== inpusExpectedArray.length) {
        error = true;
        console.log(`\n\nInsufficient Inputs:\n\nExpected Args: ${expectedStr}\nProvided: ${providedStr}\n\n`);
    }

    if (error) {
        process.exit();
    }
}


async function cluster_status() {
    const result = await artemisMongodb.status();
    const { clusterData, clusterInfo } = await cluster_data(false);
    const successfulNodes = clusterData.filter(node => {
        return _.get(node, 'status') === true;
    });
    const nodeAvailablityPercentage = Math.round(successfulNodes.length/clusterData.length * 100);
    const healthIndex = 100 - ((100 - nodeAvailablityPercentage)/2) - (clusterInfo.percentUsed/2);
    console.log(`Database: Connection ${statusIcon(result.connection)}  Database ${statusIcon(result.database)}  Collection ${statusIcon(result.collection)}`);
    console.log(`Storage: Total ${fonts.text(`${clusterInfo.totalAllocated}`, 'GREEN')}  Usage ${fonts.text(`${clusterInfo.percentUsed}%`, 'GREEN')}`);
    console.log(`Health: Nodes running ${fonts.text(`${successfulNodes.length}`, 'GREEN')}/${clusterData.length} Index ${fonts.text(`${healthIndex}%`, 'GREEN')}`);
    console.log('');
}

async function node_data(node) {
    const cacheId = 'artemis_get_data';
    let nodeData = null;
    let result = [];
    let cachedResponse = [];
    try {
        cachedResponse = await retrieveCacheResponse(cacheId);
        result = JSON.parse(cachedResponse[0].response);
    } catch (e) {
        result = await artemisMongodb.get();
        await cacheResponse(cacheId, result);
    }

    const existingNodeNames = [];
    for (let index = 0; index < result.length; index++) {
        existingNodeNames.push(result[index].node)
        if (result[index].node === node) {
            nodeData = await getAccount(result[index].accessToken);
        }
    }
    if (!nodeData) {
        console.log(`Not a valid node name ${node}, exiting nodes are ${existingNodeNames.join(', ')}`);
        return null;
    }
    console.log(nodeData);
    return nodeData;
}

async function cluster_data(enableConsole=true) {
    const cacheId = 'artemis_list_data';
    const cacheIdGdrive = 'gdrive_keys';
    const tableData = [];
    const returnData = [];
    let result = [];
    let resultGdrives = [];
    tableData.push(["Node", "Type", "Email", "Capacity", "Used (%)", "Enabled"]);
    let cachedResponse = [];
    try {
        cachedResponse = await retrieveCacheResponse(cacheId);
        result = JSON.parse(cachedResponse[0].response);
        cachedResponse = await retrieveCacheResponse(cacheIdGdrive);
        resultGdrives = JSON.parse(cachedResponse[0].response);
    } catch (e) {
        result = await artemisMongodb.get();
        resultGdrives = await gapisMongodb.get();
        await cacheResponse(cacheId, result);
        await cacheResponse(cacheIdGdrive, resultGdrives);
    }

    let promises = [];
    let promisesGDrive = [];
    let totalAllocated = 0;
    let totalUsed = 0;
    const cluster = [];
    for (let index = 0; index < result.length; index++) {
        promises.push(getAccount(result[index].accessToken));
    }
    for (let index = 0; index < resultGdrives.length; index++) {
        const gdrive = new GDrive(resultGdrives[index].client_email, resultGdrives[0].private_key);
        promisesGDrive.push(gdrive.getAccount());
    }
    promises = await Promise.allSettled(promises);
    promisesGDrive = await Promise.allSettled(promisesGDrive);
    // Dropbox
    for (let index = 0; index < result.length; index++) {
        const nodeData = _.get(result, `[${index}]`, {});
        const apiData = _.get(promises, `[${index}].value`);
        const allocated = _.get(apiData, 'allocated', 0);
        const used = _.get(apiData, 'used', 0)
        totalAllocated = totalAllocated + allocated;
        totalUsed = totalUsed + used;
        const status = apiData ? true : false;
        const percentUsed = allocated === 0 ? 0 : Math.round((used/allocated) * 100);
        cluster.push({
            ...result[index],
            status,
            api: apiData
        });
        returnData.push({
            status,
            node: _.get(nodeData, 'node'),
            email: _.get(nodeData, 'email'),
            accessToken: _.get(nodeData, 'accessToken'),
            allocated,
            percentUsed,
            enabled: Boolean(_.get(nodeData, 'enabled', false))
        });
        tableData.push([
            `${statusIcon(status)} ${nodeData.node}`,
            'DBox',
            nodeData.email,
            getReadableFileSize(allocated),
            `${getReadableFileSize(used)} ${fonts.text(`[ ${percentUsed}% ]`, 'GREEN')}`,
            _.get(nodeData, 'enabled'),
        ]);
    }
    // Google drive
    for (let index = 0; index < resultGdrives.length; index++) {
        const nodeData = _.get(resultGdrives, `[${index}]`, {});
        const apiData = _.get(promisesGDrive, `[${index}].value`, 0);
        const allocated = Number.parseInt(_.get(apiData, 'storageQuota.limit', 0));
        const used = Number.parseInt(_.get(apiData, 'storageQuota.usage', 0));
        totalAllocated = totalAllocated + allocated;
        totalUsed = totalUsed + used;
        const status = apiData ? true : false;
        const percentUsed = allocated === 0 ? 0 : Math.round((used/allocated) * 100);
        cluster.push({
            ...result[index],
            status,
            api: apiData
        });
        returnData.push({
            status,
            node: _.get(nodeData, 'node'),
            email: _.get(nodeData, 'client_email'),
            accessToken: _.get(nodeData, 'private_key_id'),
            allocated,
            percentUsed,
            enabled: Boolean(_.get(nodeData, 'enabled', false))
        });
        tableData.push([
            `${statusIcon(status)} ${nodeData.node}`,
            'GDrive',
            nodeData.client_email,
            getReadableFileSize(allocated),
            `${getReadableFileSize(used)} ${fonts.text(`[ ${percentUsed}% ]`, 'GREEN')}`,
            _.get(nodeData, 'enabled'),
        ]);
    }
    const clusterInfo = {
        totalAllocated: getReadableFileSize(totalAllocated),
        totalUsed: getReadableFileSize(totalUsed),
        percentUsed: Math.round((totalUsed/totalAllocated) * 100)
    }
    if (enableConsole) {
        tableRender(tableData, columnsLayout, 'Artemis Cluster');
        console.log(`Total Capacity: ${fonts.text(clusterInfo.totalAllocated, 'GREEN')} Used: ${fonts.text(clusterInfo.totalUsed, 'GREEN')} Percent: ${fonts.text(`${clusterInfo.percentUsed}%`, 'GREEN')}\n`)
    }
    return {
        clusterData: returnData,
        clusterInfo
    };
}

async function push_file(local, remote = null, nodeAlias = null) {
    console.log(`Uploading: ${local}`);
    const { clusterData } = await cluster_data(false);
    let node = {};

    const successfulNodes = clusterData.filter(node => {
        return _.get(node, 'status') === true;
    });
    console.log(successfulNodes);
    if (nodeAlias === null || nodeAlias === "") {
        node = successfulNodes[_.random(0, (successfulNodes.length - 1))];
        nodeAlias = node.node;
        console.log(`Node not specified, selected random node: ${nodeAlias} out of ${successfulNodes.length}`);
    }

    if (remote !== "") {
        if (!_.endsWith(remote, "/")) {
            remote = `${remote}/`
        }
    }

    // Append file name with remote path
    const filename = path.basename(local);
    remote = `${remote}${filename}`;
    console.log(`Pushing to: ${remote}`);

    const compositeObject = {
        sourceFilePath: local,
        destinationPath: remote,
        accessToken: node.accessToken,
        alias: node.node,
        email: node.email,
        password: "j************s",
    }

    await uploadFile(compositeObject);
}

async function search(query, pathId) {
    const result = await artemisMongodb.get();
    const resultGdrives = await gapisMongodb.get();
    let promises = [];
    let promisesGDrive = [];
    for (let index = 0; index < result.length; index++) {
        promises.push(searchFile(result[index].accessToken, query));
    }
    for (let index = 0; index < resultGdrives.length; index++) {
        const gdrive = new GDrive(resultGdrives[index].client_email, resultGdrives[0].private_key);
        promisesGDrive.push(gdrive.searchFile(query));
    }
    promises = await Promise.allSettled(promises);
    promisesGDrive = await Promise.allSettled(promisesGDrive);
    let matchResults = promises.map((promise, index) => {
        let matches = _.get(promise, 'value.matches', []);
        if (matches.length > 0) {
            matches = matches.map(item => {
                Object.assign(item, { accessToken: result[index].accessToken,
                    node: result[index].node, ...item.metadata })
                delete item.metadata;
                return item;
            })
        }
        return matches;
    });
    let matchResultsGDrive = promisesGDrive.map((promise, index) => {
        let matches = _.get(promise, 'value', []);
        if (matches.length > 0) {
            matches = matches.map(item => {
                Object.assign(item, { accessToken: resultGdrives[index].private_key_id,
                    node: resultGdrives[index].node, ...item.metadata })
                delete item.metadata;
                return item;
            })
        }
        return matches;
    });
    console.log(matchResults);
    console.log(matchResultsGDrive);
    matchResults = _.flatten(matchResults);
    if (pathId) {
        matchResults = matchResults.filter(item => {
            return (transformID(item.id) === pathId);
        });
    }
    matchResults.map(item => console.log(`[${fonts.text(item.node, 'GREEN')}] ${item.path_display} ${fonts.text(getReadableFileSize(item.size), 'GREEN')}    ${fonts.text(transformID(item.id), 'GRAY')}`));
    return matchResults;
}

async function download_path(query, pathId) {
    console.log('\n');
    console.log(fonts.text(`Seaching Clusters with:`), query);
    console.log('\n');
    const results = await search(query, pathId);
    if (results.length > 1) {
        console.error('Too many results');
    } else {
        try {
            let response = await getFileLink(results[0].accessToken, results[0].path_display);
            // For already existing links
            if (Object.prototype.hasOwnProperty.call(response, 'links')) {
              const links = _.get(response, 'links', []);
              const linkData = links.find(sharedMetadata => {
                return (sharedMetadata.path_lower.includes(query.toLowerCase()))
              });
              response = linkData;
            }
            console.log(`${hyperlinker(`Download`, _.get(response, 'url'))}`);
        } catch(e) {
            console.error(e);
        }
    }

}


async function arg_parser() {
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
        'pull',
        'status',
        'search'
    ];
    const validInputStr = valid_inputs.join("\n");
    if (nargs === 0) {
        console.log(`No command given.\n\nTAvailable Commands:\n\n${validInputStr}\n\n`);
        return;
    };
    command = largs[0];
    largs.shift();
    params = largs;

    switch (command) {
        case valid_inputs[0]:
            const nodeName = params[0] || "";
            param_validation([nodeName], ["Node Name"]);
            node_data(nodeName);
            break;
        case valid_inputs[1]:
            cluster_data();
            break;
        case valid_inputs[2]:
            // Example: /home/xyz.zip /BUILD atlas_0908
            const localPath = params[0] || "";
            const remotePath = params[1] || "";
            const node = params[2] || "";
            param_validation([localPath], ["Local Path"]);
            push_file(localPath.trim(), remotePath.trim(), node.trim());
            break;
        case valid_inputs[3]:
            const path_pattern = params[0] || "";
            const pullPathId = params[1] || null;
            param_validation([path_pattern], ["Query"]);
            download_path(path_pattern, pullPathId);
            break;
        case valid_inputs[4]:
            cluster_status();
            break;
        case valid_inputs[5]:
            const query = params[0] || "";
            const pathId = params[1] || null;
            param_validation([query], ["Query"]);
            search(query, pathId);
            break;
        default:
            console.log(`Unidentified command: '${command}'\n\nAvailable Commands:\n\n${validInputStr}\n\n`);
            return;
            break;
    }
}

arg_parser();