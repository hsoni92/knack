const path = require('path');
const fs = require('fs');
const _ = require('lodash');
const chalk = require('chalk');
const { table, getBorderCharacters } = require('table');

var args = process.argv.slice(2);
const prismuiPath = args[0];
const reactPath = args[1];

fs.readdir(prismuiPath, (e, prismfiles) => {
    fs.readdir(reactPath, (e, reactFiles) => {
        const allDirs = _.union(prismfiles, reactFiles);
        const cross=chalk.bold.rgb(255, 0, 0)('\u2717')
        const tick=chalk.bold.rgb(0, 255, 0)('\u2713')
        let hasReact = cross, hasPrismui = cross, tableArray = [];

        tableArray.push(["#", "Ticket", "PrismUI", "React"])
        allDirs.forEach((dir, index) => {
            hasReact = cross, hasPrismui = cross;
            if (prismfiles.includes(dir)) {
                hasReact = tick;
            }
            if (reactFiles.includes(dir)) {
                hasPrismui = tick;
            }
            
            tableArray.push([index, dir, hasPrismui, hasReact]);
        });
        const config = {
            border: getBorderCharacters(`norc`),
            columnDefault: {
                width: 30,
            },
            columns: [
                {
                    width: 2,
                    alignment: 'center'
                },
                {
                    width: 80,
                    alignment: 'left'
                },
                {
                    width: 10,
                    alignment: 'center'
                },
                {
                    width: 10,
                    alignment: 'center'
                }

            ]
        };
        console.log(table(tableArray, config));
    });
});