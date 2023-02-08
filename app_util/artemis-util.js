const hyperlinker = require('hyperlinker');
const path = require('path');
const _ = require('lodash');
const MongoConnect = require('./mongodb.js');
const artemisMongodb = new MongoConnect('hsoni', 'artemis_cluster');

const {
    fonts,
    artemisActionDirect,
    tableRender,
    getReadableFileSize
} = require('./common.js');
const {
    uploadFile,
    downloadFile,
    getAccount,
    searchFile
} = require('./dropbox-common.js');

const {
    ARTEMIS_ACTIONS
} = require('./constants.js');
const { machine } = require('os');
const { match } = require('assert');

const SYMBOL_DOT = '\u2022';
const NAV_SYMBOL = '\u21F1';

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
            width: 5,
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


async function show_cluster() {
    const tableData = [];
    tableData.push(["Node", "Email", "Capacity", "Used (%)", "Enabled"]);
    const result = await artemisMongodb.get();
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
        cluster.push({
            ...result[index],
            status,
            api: apiData
        });
        tableData.push([
            `${statusIcon(status)} ${nodeData.node}`,
            nodeData.email,
            getReadableFileSize(allocated),
            `${getReadableFileSize(used)} ${fonts.text(Math.round((used/allocated) * 100), 'GREEN')}%`,
            _.get(nodeData, 'enabled'),
        ]);
    }
    // console.log(cluster);
    tableRender(tableData, columnsLayout, 'Artemis Cluster');
    console.log(`Total Capacity: ${fonts.text(getReadableFileSize(totalAllocated), 'GREEN')} Used: ${fonts.text(getReadableFileSize(totalUsed), 'GREEN')} Percent: ${fonts.text(`${(Math.round((totalUsed/totalAllocated) * 100))}%`, 'GREEN')}\n`)
}

async function push_file(local, remote = null, nodeAlias = null) {
    console.log(`Uploading: ${local}`);
    let node_list = await artemisActionDirect(ARTEMIS_ACTIONS.LIST_NODE, { status: true });
    node_list = _.get(node_list, 'data.rows');
    node_list = node_list.map(item => {
        return _.get(item, 'dbReference.alias');
    });
    if (nodeAlias === null || nodeAlias === "") {
        nodeAlias = node_list[_.random(0, (node_list.length - 1))];
        console.log(`Node not specified, selected random node: ${nodeAlias} out of ${node_list}`);
    }
    let { data } = await artemisActionDirect(ARTEMIS_ACTIONS.GET_NODE, { status: true, node: nodeAlias });
    const { node, status, message, error } = data;

    if (status === 'failed') {
        console.log(message);
        error ? console.log(`Error: ${error}`) : '';
        process.exit();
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
        accessToken: node.dbReference.access_token,
        alias: node.dbReference.alias,
        email: node.dbReference.email,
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
        await downloadFile({
            accessToken: results[0].accessToken,
            remotePath: results[0].path_display
        });
    }

}


function arg_parser() {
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
            show_cluster();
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