const path = require('path');
const fs = require('fs');
const _ = require('lodash');
const chalk = require('chalk');
const { table, getBorderCharacters } = require('table');



function param_validation(param,narg_expected,error_detail) {
    // # dont consider empty element as param input
    // while("" in param) :
    //   param.remove("")
    // if (narg_expected != len(param)):
    //   print error_detail
    //   sys.exit()
    // return param

}

function show_all_cluster() {
    // Gen table view
}



function show_cluster(IP) {
    // Show table row wrt matching ip
}


function warn_multiple_cluster_ip_by_desc(param) {
//    desc to check conflic or no ips, return table
}


function get_cluster_ip_by_desc(param) {
//   desc to ip
}

function delete_cluster(param) {
    // delete using ip
}


function add_cluster(param_list) {
    // query = "INSERT INTO CLUSTERS (IP, OWNER, TYPE, DESCRIPTION) VALUES ('{0}','{1}','{2}','{3}')".format(IP,OWNER,TYPE,DESCRIPTION)
}


function arg_parser() {
    var args = process.argv.slice(2);
    const prismuiPath = args[0];
    const reactPath = args[1];
    // nargs = len(sys.argv)
    // largs = sys.argv
    // valid_inputs = [
    //   'all',
    //   'get_ip_warn',
    //   'get_ip',
    //   'add',
    //   'delete'
    // ]
    // if (nargs < 2):
    //   print "No Inputs given. Try below commands: %s" % valid_inputs
    //   sys.exit()
    // command = largs[1]
    // params = largs[2:]
    // # print ('command received:%s' % command)
    // # print ('params received:%s' % params)
    // if command == valid_inputs[0]:
    //   show_all_cluster()
    // elif command == valid_inputs[1]:
    //   # Example: anc-mcp
    //   warn_multiple_cluster_ip_by_desc(params)
    // elif command == valid_inputs[2]:
    //   # Example: anc-mcp
    //   get_cluster_ip_by_desc(params)
    // elif command == valid_inputs[3]:
    //   # Example: '10.5.3.48','Himanshu Soni','PC','DESC something'
    //   parsed_params=params[0].split("|")
    //   add_cluster(parsed_params)
    // elif command == valid_inputs[4]:
    //   # Example: 10.5.4.3
    //   delete_cluster(params)
    // else:
    //   print "Unknown Command: `%s`" % command
    //   print "Try these commands: %s" % valid_inputs
    //   sys.exit()
}

arg_parser()
// conn close

var mysql      = require('mysql');
var connection = mysql.createConnection({
  host     : 'freedb.tech',
  user     : 'freedbtech_hsonifreedb',
  password : 'jonathandavis',
  database : 'freedbtech_hsonifreedb'
});
 
connection.connect();
 
connection.query('SELECT * FROM hshell_cluster', function (error, results, fields) {
  if (error) throw error;
  console.log('The solution is: ', results[0]);
});
 
connection.end();
