const hyperlinker = require('hyperlinker');
const path = require('path');
const _ = require('lodash');
const MongoConnect = require('./mongodb.js');
const artemisMongodb = new MongoConnect('hsoni', 'artemis_cluster');
const util = require('util')

const {
    fonts,
    artemisActionDirect,
    tableRender,
    getReadableFileSize,
    isHostReachable,
    cacheResponse,
    retrieveCacheResponse
} = require('./common.js');
const {
    uploadFile,
    getFileLink,
    downloadFile,
    getAccount,
    searchFile
} = require('./dropbox.js');

const {
    ARTEMIS_ACTIONS
} = require('./constants.js');
const { machine } = require('os');
const { match } = require('assert');

const SYMBOL_DOT = '\u2022';
const NAV_SYMBOL = '\u21F1';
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
            width: 30,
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

async function cluster_data(enableConsole=true) {
    const cacheId = 'artemis_list_data';
    const tableData = [];
    const returnData = [];
    let result = [];
    tableData.push(["Node", "Email", "Capacity", "Used (%)", "Enabled"]);
    let cachedResponse = [];
    try {
        cachedResponse = await retrieveCacheResponse(cacheId);
        result = JSON.parse(cachedResponse[0].response);
    } catch (e) {
        result = await artemisMongodb.get();
        await cacheResponse(cacheId, result);
    }

    let promises = [];
    let totalAllocated = 0;
    let totalUsed = 0;
    const cluster = [];
    for (let index = 0; index < result.length; index++) {
        promises.push(getAccount(result[index].accessToken));
    }
    promises = await Promise.allSettled(promises);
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
            nodeData.email,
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

async function search(query) {
    const result = await artemisMongodb.get();
    let promises = [];
    for (let index = 0; index < result.length; index++) {
        promises.push(searchFile(result[index].accessToken, query));
    }
    promises = await Promise.allSettled(promises);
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
    matchResults = _.flatten(matchResults);
    matchResults.map(item => console.log(`[${fonts.text(item.node, 'GREEN')}] ${item.path_display} ${fonts.text(getReadableFileSize(item.size), 'GREEN')}`));
    console.log(`\n${matchResults.length} results\n`)
    return matchResults;
}

async function pull_file(query) {
    console.log('\n');
    console.log(fonts.text(` Seaching Cluster:`), query);
    console.log('\n');
    const results = await search(query);
    if (results.length > 1) {
        console.error('Too many results');
    } else {
        try {
            const response = await getFileLink(results[0].accessToken, results[0].path_display);
        } catch(e) {
            console.error(e);
        }
        console.log(response);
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
            cluster_data();
            break;
        case valid_inputs[1]:
            // Example: /home/xyz.zip /BUILD atlas_0908
            const localPath = params[0] || "";
            const remotePath = params[1] || "";
            const node = params[2] || "";
            param_validation([localPath], ["Local Path"]);
            push_file(localPath.trim(), remotePath.trim(), node.trim());
            break;
        case valid_inputs[2]:
            const path_pattern = params[0] || "";
            param_validation([path_pattern], ["Query"]);
            pull_file(path_pattern);
            break;
        case valid_inputs[3]:
            cluster_status();
            break;
        case valid_inputs[4]:
            const query = params[0] || "";
            param_validation([query], ["Query"]);
            search(query);
            break;
        default:
            console.log(`Unidentified command: '${command}'\n\nAvailable Commands:\n\n${validInputStr}\n\n`);
            return;
            break;
    }
}

arg_parser();