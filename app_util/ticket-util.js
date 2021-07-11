const path = require('path');
const fs = require('fs');
const _ = require('lodash');
const chalk = require('chalk');
const { tableRender } = require('./common.js');

function ticketList(prismuiPath, reactPath) {
  fs.readdir(prismuiPath, (e, prismfiles) => {
      fs.readdir(reactPath, (e, reactFiles) => {
          const allDirs = _.union(prismfiles, reactFiles);
          const cross=chalk.bold.rgb(255, 0, 0)('\u25A0');
          const tick=chalk.bold.rgb(0, 255, 0)('\u25A0');
          const warning=chalk.bold.rgb(255, 202, 40)('\u25A0');
          let hasReact = cross, hasPrismui = cross, tableData = [], pversion = 'NA';
  
          tableData.push(["#", "Ticket", "PrismUI", "React"])
          allDirs.forEach((dir, index) => {
              hasReact = cross, hasPrismui = cross;
              if (prismfiles.includes(dir)) {
                  hasPrismui = tick;
                  if (!fs.existsSync(`${prismuiPath}/${dir}/prismui/prism/aphrodite/package.json`)) {
                      hasPrismui = warning;
                  } else {
                      const packagefile = require(`${prismuiPath}/${dir}/prismui/prism/aphrodite/package.json`);
                      pversion = packagefile["dependencies"]["ntnx-react-ui-app"];
                  }
              }
              if (reactFiles.includes(dir)) {
                  hasReact = tick;
                  if (!fs.existsSync(`${reactPath}/${dir}/prism-ui-ntnx-react-ui-app/services/package.json`)) {
                      hasPrismui = warning;
                  }
              }
              tableData.push([index, dir, hasPrismui, hasReact]);
          });
          tableRender(tableData, null, 'Ticket List');
      });
  });
}

function ticketInfo(prismuiPath, reactPath) {
    fs.readdir(prismuiPath, (e, prismfiles) => {
        fs.readdir(reactPath, (e, reactFiles) => {
            const allDirs = _.union(prismfiles, reactFiles);
            const cross=chalk.bold.rgb(255, 0, 0)('\u25A0');
            const tick=chalk.bold.rgb(0, 255, 0)('\u25A0');
            const warning=chalk.bold.rgb(255, 202, 40)('\u25A0');
            let hasReact = cross, hasPrismui = cross, tableData = [], pversion = 'NA';
    
            tableData.push(["#", "Ticket", "PrismUI", "React"])
            allDirs.forEach((dir, index) => {
                hasReact = cross, hasPrismui = cross;
                if (prismfiles.includes(dir)) {
                    hasPrismui = tick;
                    if (!fs.existsSync(`${prismuiPath}/${dir}/prismui/prism/aphrodite/package.json`)) {
                        hasPrismui = warning;
                    } else {
                        const packagefile = require(`${prismuiPath}/${dir}/prismui/prism/aphrodite/package.json`);
                        pversion = packagefile["dependencies"]["ntnx-react-ui-app"];
                    }
                }
                if (reactFiles.includes(dir)) {
                    hasReact = tick;
                    if (!fs.existsSync(`${reactPath}/${dir}/prism-ui-ntnx-react-ui-app/services/package.json`)) {
                        hasPrismui = warning;
                    }
                }
                tableData.push([index, dir, hasPrismui, hasReact]);
            });
            tableRender(tableData, null, 'Ticket List');
        });
    });
  }


function arg_parser() {
    const largs = process.argv.slice(2);
    const nargs = largs.length;
    const valid_inputs = [
        'list',
        'info'
    ];
    const validInputStr = valid_inputs.join("\n");
    if (nargs === 0) {
        console.log(`No command given.\n\nTry these commands:\n\n${validInputStr}\n\n`);
        return;
    };
    command = largs[0];
    largs.shift();
    params = largs;
    const prismuiPath = params[0];
    const reactPath = params[1];
    if (!fs.existsSync(prismuiPath)) {
        console.log(`Path ${prismuiPath} does not exist`);
        process.exit();
    }
    if (!fs.existsSync(reactPath)) {
        console.log(`Path ${reactPath} does not exist`);
        process.exit();
    }

    switch (command) {
        case valid_inputs[0]:
            ticketList(prismuiPath, reactPath);
            break;
        case valid_inputs[1]:
            ticketInfo(prismuiPath, reactPath);
            break;
        default:
            console.log(`No Inputs given.\n\nTry below commands: ${valid_inputs}\n\n`);
            return;
            break;
    }
}

arg_parser()