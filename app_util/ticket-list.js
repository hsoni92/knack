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
        const cross=chalk.bold.rgb(255, 0, 0)('\u2717')
        const tick=chalk.bold.rgb(0, 255, 0)('\u2713')
        let hasReact = cross, hasPrismui = cross, tableData = [];

        tableData.push(["#", "Ticket", "PrismUI", "React"])
        allDirs.forEach((dir, index) => {
            hasReact = cross, hasPrismui = cross;
            if (prismfiles.includes(dir)) {
                hasReact = tick;
            }
            if (reactFiles.includes(dir)) {
                hasPrismui = tick;
            }
            tableData.push([index, dir, hasPrismui, hasReact]);
        });
        tableRender(tableData, null, 'Ticket List');
    });
});