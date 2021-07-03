const path = require('path');
const _ = require('lodash');
const chalk = require('chalk');
const {
    getClusterTable,
    getClusterFromIP,
    deleteClusterFromIP,
    addClusterRow,
    tableRender,
} = require('./common.js');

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
        }

    ]
};

function param_validation(param, narg_expected, error_detail) {
    // # dont consider empty element as param input
    // while("" in param) :
    //   param.remove("")
    // if (narg_expected != len(param)):
    //   print error_detail
    //   sys.exit()
    // return param

}

function show_all_cluster() {
    getClusterTable((error, results, fields) => {
        if (error) {
            console.log("Cluster list failed");
            console.log(error);
            return;
        };
        const tableData = [];
        tableData.push(["IP Address", "Owner", "Type", "Tag"]);
        results.forEach(row => {
            tableData.push([row.ip, row.owner, row.type, row.tag]);
        });
        tableRender(tableData, columnsLayout);
    })
}



function show_cluster(IP) {
    getClusterFromIP(IP, (error, results, fields) => {
        if (error) throw error;
        const tableData = [];
        tableData.push(["IP Address", "Owner", "Type", "Tag"]);
        results.forEach(row => {
            tableData.push([row.ip, row.owner, row.type, row.tag]);
        });
        tableRender(tableData, columnsLayout);
    })
}


function warn_multiple_cluster_ip_by_desc(param) {
    //    desc to check conflic or no ips, return table
}


function get_cluster_ip_by_tag(param) {
    //   desc to ip
}

function delete_cluster(param) {
    deleteClusterFromIP(param[0], (error, results, fields) => {
        if (error) throw error;
        console.log(`${results.affectedRows} rows deleted.`)
        show_all_cluster();
    })
}


function add_cluster(param_list) {
    addClusterRow(param_list, (error, results, fields) => {
        if (error) {
            if(error.errno==1062){
                console.error(`IP Address ${param_list[0]} already exists`);
                show_cluster(param_list[0]);
                return;
            }
            console.error(`Failed to add ${param_list[0]}`);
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
        'delete'
    ];
    if (nargs === 0) {
        console.log(`No Inputs given. Try below commands: ${valid_inputs}`);
        return;
    };
    command = largs[0];
    largs.shift();
    params = largs;

    console.log(`command received: ${command}`);
    console.log(`params received:  ${params}`);
    switch (command) {
        case valid_inputs[0]:
            show_all_cluster();
            break;
        case valid_inputs[1]:
            warn_multiple_cluster_ip_by_desc()
            break;
        case valid_inputs[2]:
            get_cluster_ip_by_tag()
            break;
        case valid_inputs[3]:
            // Example: '10.5.3.48', 'Himanshu Soni', 'PC', 'DESC something'
            const parsed_params = params[0].split("|")
            add_cluster(parsed_params)
            break;
        case valid_inputs[4]:
            // Example: 10.5.4.3
            delete_cluster(params)
            break;
        default:
            console.log(`No Inputs given.\n\nTry below commands: ${valid_inputs}\n\n`);
            return;
            break;
    }
}

arg_parser()