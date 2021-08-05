const hyperlinker = require('hyperlinker');
const {
    fonts,
    artemisActionDirect,
    tableRender,
    isHostReachable
} = require('./common.js');

const {
    ARTEMIS_ACTIONS
} = require('./constants.js');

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
    const { rows } = data;

    tableData.push(["Alias", "Available", "Capacity"]);
    let total_gb = 0;
    let available_gb = 0;

    if (rows.length > 0) {
        rows.forEach(row => {
            const { dbReference, total_space, available_space, total_space_gigabytes, available_space_gigabytes } = row;
            tableData.push([`${statusIcon(true)} ${dbReference.alias}`, available_space, total_space]);
            total_gb = total_gb + total_space_gigabytes;
            available_gb = available_gb + available_space_gigabytes;
        });
        console.log(fonts.text(`\nTotal Capacity:`), `${total_gb} GB`, fonts.text(`Available:`), `${available_gb} GB`);
        tableRender(tableData, columnsLayout, "Nodes");
        return;
    }
    console.log(data);
}

function push_file(local, remote) {
    // TODO
}


function arg_parser() {
    const largs = process.argv.slice(2);
    const nargs = largs.length;
    const valid_inputs = [
        'list',
        'push',
        'pull',
        'status'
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
            // Example: /home/xyz.zip /BUILD
            const localPath = params[0] || "";
            const remotePath = params[1] || "";
            param_validation([localPath, remotePath], ["Local Path", "Remote Path"]);
            push_file(tagw.trim())
            break;
        case valid_inputs[2]:
            break;
        case valid_inputs[3]:
            break;
        case valid_inputs[4]:
            break;
        default:
            console.log(`Unidentified command: '${command}'\n\nAvailable Commands:\n\n${validInputStr}\n\n`);
            return;
            break;
    }
}

arg_parser();