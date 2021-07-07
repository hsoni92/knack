const path = require('path');
const fs = require('fs');
const _ = require('lodash');
const chalk = require('chalk');
const { tableRender } = require('./common.js');

var args = process.argv.slice(2);
const prismuiPath = args[0];
const reactPath = args[1];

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
            tableData.push([index, dir, `${hasPrismui}  ${pversion}`, hasReact]);
        });
        tableRender(tableData, null, 'Ticket List');
    });
});