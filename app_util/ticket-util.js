const path = require('path');
const fs = require('fs');
const _ = require('lodash');
const chalk = require('chalk');
const exec = require('child_process').exec;
const pm2 = require('pm2');
const { tableRender, fonts } = require('./common.js');
const SYMBOL_DOT = '\u2022';

function pm2StatusRender(status) {
    switch (status) {
        case 'online':
            return `PM2 ${fonts.text(SYMBOL_DOT, 'GREEN')}`;
        case 'stopped':
            return `PM2 ${fonts.text(SYMBOL_DOT, 'RED')}`;
        default:
            return `PM2 ${fonts.text(SYMBOL_DOT, 'GRAY')}`;
    }
}

function matchPM2Process(pm2list, pathLocation) {
    let pm2Prismui = _.filter(pm2list, (item) => {
        return ((_.get(item, 'pm2_env.pm_cwd', '')).includes(`${pathLocation}`));
    });
    pm2Prismui = _.first(pm2Prismui) || {};
    return _.get(pm2Prismui, 'pm2_env.status', '');
}

function ticketList(prismuiPath, reactPath) {
    pm2.list((err, pm2list) => {
        fs.readdir(prismuiPath, (e, prismfiles) => {
            fs.readdir(reactPath, (e, reactFiles) => {
                const allDirs = _.union(prismfiles, reactFiles);
                const cross = chalk.bold.rgb(255, 0, 0)(SYMBOL_DOT);
                const tick = chalk.bold.rgb(0, 255, 0)(SYMBOL_DOT);
                const warning = chalk.bold.rgb(255, 202, 40)(SYMBOL_DOT);
                let hasReact = cross, hasPrismui = cross, tableData = [], prismStatus = '', reactStatus = '';

                tableData.push(["#", "Ticket", "PrismUI", "React"])
                allDirs.forEach((dir, index) => {
                    hasReact = cross, hasPrismui = cross;
                    if (prismfiles.includes(dir)) {
                        hasPrismui = tick;
                        if (!fs.existsSync(`${prismuiPath}/${dir}/prismui/prism/aphrodite/package.json`)) {
                            hasPrismui = warning;
                        }
                        prismStatus = matchPM2Process(pm2list, `${prismuiPath}/${dir}`);
                    }
                    if (reactFiles.includes(dir)) {
                        hasReact = tick;
                        if (!fs.existsSync(`${reactPath}/${dir}/prism-ui-ntnx-react-ui-app/services/package.json`)) {
                            hasPrismui = warning;
                        }
                        reactStatus = matchPM2Process(pm2list, `${reactPath}/${dir}`);
                    }
                    tableData.push([index, dir, `Repo ${hasPrismui}   ${pm2StatusRender(prismStatus)}`, `Repo ${hasReact}   ${pm2StatusRender(reactStatus)}`]);
                });
                tableRender(tableData, null, 'Ticket List');
            });
        });
        pm2.disconnect();
    });
}

function ticketInfo(prismuiPath, reactPath) {
    if (!fs.existsSync(prismuiPath)) {
        console.log(`Path ${prismuiPath} does not exist`);
        process.exit();
    }

    pm2.list((err, pm2list) => {
        // prismui
        let pversion = 'Not Found', proxyHost = 'Not Found';
        if (fs.existsSync(`${prismuiPath}/prism/aphrodite/package.json`)) {
            const packagefile = require(`${prismuiPath}/prism/aphrodite/package.json`);
            pversion = packagefile["dependencies"]["ntnx-react-ui-app"];
        }
        if (fs.existsSync(`${prismuiPath}/prism/aphrodite/anteros/projects/ssp/dev_ui_server/my_local_config.js`)) {
            const pirsmUIConfigfile = require(`${prismuiPath}/prism/aphrodite/anteros/projects/ssp/dev_ui_server/my_local_config.js`);
            proxyHost = pirsmUIConfigfile["app"]["proxyHost"];
        }

        console.log(fonts.text('\n PrismUI Repo:'));
        const prismStatus = matchPM2Process(pm2list, prismuiPath);
        exec(`cd ${prismuiPath}; git rev-parse --abbrev-ref HEAD;`, (err, gitBranch, stderr) => {
            console.log(` Git Branch: ${gitBranch}`.trimEnd('\n'));
            console.log(` NTNX React App Version: ${pversion}`);
            console.log(` Proxy Host: ${proxyHost}`);
            console.log(` Status: ${(prismStatus === '') ? 'Offline' : prismStatus}`);

            // react
            if (fs.existsSync(reactPath)) {
                let rpversion = 'Not Found', mainLink = 'Not Found';
                if (fs.existsSync(`${reactPath}/services/node_modules/prism-subapps-react-common/package.json`)) {
                    const rpfile = require(`${reactPath}/services/node_modules/prism-subapps-react-common/package.json`);
                    rpversion = rpfile["dependencies"]["networking_api_project"];
                }
                if (fs.existsSync(`${reactPath}/services/my-local-dev.js`)) {
                    const ntnxConfFile = require(`${reactPath}/services/my-local-dev.js`);
                    mainLink = ntnxConfFile["aphroditeMain"];
                }
                console.log(fonts.text('\n NTNX React Repo:'));
                const reactStatus = matchPM2Process(pm2list, reactPath);
                exec(`cd ${reactPath}; git rev-parse --abbrev-ref HEAD;`, (err, gitBranch, stderr) => {
                    console.log(` Git Branch: ${gitBranch}`.trimEnd('\n'));
                    console.log(` Network SDK Version: ${rpversion}`);
                    console.log(` Prism UI Symlink: ${mainLink}`);
                    console.log(` Status: ${(reactStatus === '') ? 'Offline' : reactStatus}\n\n`);
                });
            } else {
                console.log(fonts.text(' React Repo: Not created\n\n', 'YELLOW'));
            }
        });
        pm2.disconnect();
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