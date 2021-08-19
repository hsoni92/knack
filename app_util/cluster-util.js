const hyperlinker = require('hyperlinker');
const {
    fonts,
    getClusterTable,
    getClusterFromIP,
    getIPFromTag,
    deleteClusterFromIP,
    addClusterRow,
    tableRender,
    validateIPAddress,
    isHostReachable
} = require('./common.js');

const SYMBOL_DOT = '\u2022';
const NAV_SYMBOL = '\u21F1';
function hostStatus(isReachable) {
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
            width: 20,
            alignment: 'left'
        },
        {
            width: 5,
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

function show_all_cluster(status = false) {
    getClusterTable(async (error, results, fields) => {
        if (error) {
            console.log("Cluster list failed");
            console.log(error);
            return;
        };
        const tableData = [];
        tableData.push(["IP Address", "Owner", "Type", "Tag", ""]);
        for (const row of results) {
            if (status) {
                const isReachable = await isHostReachable(row.ip);
                tableData.push([`${hostStatus(isReachable)} ${row.ip}`, row.owner, row.type, row.tag, ` ${hyperlinker(` ${NAV_SYMBOL}  `, `http://${row.ip}`)}`]);
            } else {
                tableData.push([row.ip, row.owner, row.type, row.tag, ` ${hyperlinker(` ${NAV_SYMBOL}  `, `http://${row.ip}`)}`]);
            }
        };
        tableRender(tableData, columnsLayout, 'Clusters');
    })
}



function show_cluster(ip) {
    getClusterFromIP(ip, (error, results, fields) => {
        if (error) throw error;
        const tableData = [];
        tableData.push(["IP Address", "Owner", "Type", "Tag"]);
        results.forEach(row => {
            tableData.push([row.ip, row.owner, row.type, row.tag]);
        });
        tableRender(tableData, columnsLayout);
    })
}


function warn_multiple_ips_by_tag(tag) {
    getIPFromTag(tag, (error, results, fields) => {
        const tableData = [];
        tableData.push(["IP Address", "Owner", "Type", "Tag"]);
        if (results.length === 1) {
            console.log(`\nMatching IP Address Found: ${results[0].ip}\n`);
            return;
        }
        if (results.length > 0) {
            results.forEach(row => {
                tableData.push([row.ip, row.owner, row.type, row.tag]);
            });
            console.log(`\nWARNING: Multiples IP Addresses were found for Tag: ${tag}.
            \n\nConflicting IP Addresses list:\n`);
            tableRender(tableData, columnsLayout);
            console.log(`\nUsing First: ${results[0].ip}\n`);
            return;
        }
        if (results.length === 0) {
            console.log(`\nNo Matching IP Address found for Tag: ${tag}\n`);
            return;
        }
        return;
    })
}


function get_ip_from_tag(tag) {
    getIPFromTag(tag, (error, results, fields) => {
        if (results.length > 0) {
            console.log(results[0].ip);
            return;
        }
        return;
    })
}

function delete_cluster(ips) {
    ips.forEach(ip => {
        deleteClusterFromIP(ip, (error, results, fields) => {
            if (error) throw error;
            console.log(`${results.affectedRows} row(s) deleted for ${ip}`)
        })
    });
}


function add_cluster(param_list) {
    const temp = param_list;
    param_list = [];
    temp.forEach(param => {
        param_list.push(param.trim());
    });
    if (!validateIPAddress(param_list[0])) {
        console.log(`'${param_list[0]}' is not a valid IP Address`);
        process.exit();
    }
    addClusterRow(param_list, (error, results, fields) => {
        if (error) {
            if (error.errno == 1062 || error.errno == 19) {
                console.error(`IP Address ${param_list[0]} already exists`);
                show_cluster(param_list[0]);
                return;
            }
            console.error(`Failed to add ${param_list[0]}: ${error}`);
            return;
        }
        if (results.affectedRows < 1) {
            console.log("Failed: Could not add cluster data.");
            return;
        }
        show_cluster(param_list[0]);
    })
}


function arg_parser() {
    const largs = process.argv.slice(2);
    const nargs = largs.length;
    const valid_inputs = [
        'list',
        'get_ip_warn',
        'get_ip',
        'add',
        'delete',
        'status'
    ];
    const validInputStr = valid_inputs.join("\n");
    if (nargs === 0) {
        console.log(`No command given.\n\nTry these commands:\n\n${validInputStr}\n\n`);
        return;
    };
    command = largs[0];
    largs.shift();
    params = largs;

    switch (command) {
        case valid_inputs[0]:
            show_all_cluster();
            break;
        case valid_inputs[1]:
            // Example: 7.7.7.7
            const tagw = params[0] || "";
            param_validation([tagw], ["Tag"]);
            warn_multiple_ips_by_tag(tagw.trim())
            break;
        case valid_inputs[2]:
            // Example: xi-new
            const tag = params[0] || "";
            param_validation([tag], ["Tag"]);
            get_ip_from_tag(tag.trim())
            break;
        case valid_inputs[3]:
            // Example: "7.7.7.5 | Himanshu | PC | him-1"
            const compositeInput = params[0] || "";
            param_validation([compositeInput], ["'IP Address|Owner|Type|Tag'"]);
            const parsed_params = params[0].split("|");
            param_validation(parsed_params, ["IP Address", "Owner", "Type", "Tag"]);
            add_cluster(parsed_params)
            break;
        case valid_inputs[4]:
            // Example: 10.5.4.3
            const ip = params[0] || "";
            param_validation([ip], ["IP Address"]);
            delete_cluster(params)
            break;
        case valid_inputs[5]:
            show_all_cluster(true);
            break;
        default:
            console.log(`No Inputs given.\n\nTry below commands: ${valid_inputs}\n\n`);
            return;
            break;
    }
}

arg_parser();