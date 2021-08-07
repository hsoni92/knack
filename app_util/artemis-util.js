const hyperlinker = require('hyperlinker');
const path = require('path');
const _ = require('lodash');
const {
    fonts,
    artemisActionDirect,
    tableRender,
    isHostReachable
} = require('./common.js');
const {
    uploadFile,
    downloadFile
} = require('./dropbox-common.js');

const {
    ARTEMIS_ACTIONS
} = require('./constants.js');
const { result, pull } = require('lodash');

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
            width: 10,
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
    let { data } = await artemisActionDirect(ARTEMIS_ACTIONS.LIST_NODE, { status: true });
    const { rows, status, message, error } = data;

    if (status === 'failed') {
        console.log(message);
        error ? console.log(`Error: ${error}`) : '';
        process.exit();
    }

    tableData.push(["Alias", "Available", "Capacity"]);
    let total_gb = 0;
    let available_gb = 0;

    if (rows.length > 0) {
        rows.forEach(row => {
            const { dbReference, total_space, available_space, total_space_gigabytes, available_space_gigabytes, status } = row;
            tableData.push([`${statusIcon((status === 'success'))} ${dbReference.alias}`, available_space, total_space]);
            total_gb = total_gb + total_space_gigabytes;
            available_gb = available_gb + available_space_gigabytes;
        });
        const unused = (total_gb === available_gb);
        total_gb = Math.round(total_gb);
        available_gb = Math.round(available_gb);
        console.log(fonts.text(`\nTotal Capacity:`), `${total_gb}GB`, fonts.text(`Available:`), `${unused ? '' : '~'}${available_gb}GB`);
        tableRender(tableData, columnsLayout, "Nodes");
        return;
    }
    console.log(data);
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
    console.log('\n');
    console.log(fonts.text(` Seaching Cluster:`), query);
    console.log('\n');

    let { data } = await artemisActionDirect(ARTEMIS_ACTIONS.SEARCH_NODE, { query });
    const { status, message, error, searchResults } = data;
    if (status === 'failed') {
        console.log(message);
        error ? console.log(`Error: ${error}`) : '';
        process.exit();
    }

    searchResults.forEach(searchResult => {
        const { results, alias, email } = searchResult;
        if (results.length > 0) {
            const nodeName = ` ${alias}[${email}]`.bold;
            results.forEach(result => {
                console.log(`${nodeName}: ${result}`);
            });
        }
    });
    console.log('\n');
}

async function pull_file(query) {
    console.log('\n');
    console.log(fonts.text(` Seaching Cluster:`), query);
    console.log('\n');

    let { data } = await artemisActionDirect(ARTEMIS_ACTIONS.SEARCH_NODE, { query });
    const { status, message, error, searchResults } = data;
    if (status === 'failed') {
        console.log(message);
        error ? console.log(`Error: ${error}`) : '';
        process.exit();
    }

    for (const searchResult of searchResults) {
        const { results, alias, email, access_token } = searchResult;
        if (results.length > 0) {
            const nodeName = ` ${alias}[${email}]`.bold;
            for (const results of results) {
                console.log(`${nodeName}: ${result}`);
                const compositeObject = {
                    remotePath: result,
                    accessToken: access_token,
                    alias,
                    email,
                    password: "j************s",
                }
                await downloadFile(compositeObject);
            };
        }
    };
    console.log('\n');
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