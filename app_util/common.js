const mysql = require('mysql');
const chalk = require('chalk');
const _ = require('lodash');
const { table, getBorderCharacters } = require('table');

const pool = mysql.createPool({
    host: 'freedb.tech',
    user: 'freedbtech_hsonifreedb',
    password: 'jonathandavis',
    database: 'freedbtech_hsonifreedb'
});

const COMMON_CONST = {
    CLUSTER_TABLE: 'hshell_cluster'
};

const COLORS = {
    CYAN: { r: 128, g: 222, b: 255 },
    GRAY: { r: 119, g: 136, b: 153 },
    WHITE: { r: 255, g: 255, b: 255 },
    GREEN: { r: 118, g: 255, b: 3 },
    YELLOW: { r: 255, g: 202, b: 40 },
    RED: { r: 244, g: 67, b: 54 }
}

const fonts = {
    text: (text, color = 'CYAN') => {
        let { r, g, b } = (COLORS.hasOwnProperty(color))
            ? COLORS[color]
            : COLORS.WHITE;
        return chalk.bold.rgb(r, g, b)(text);
    }
}


module.exports = {
    fonts,
    pool,
    isJson: (item) => {
        item = typeof item !== "string"
            ? JSON.stringify(item)
            : item;

        try {
            item = JSON.parse(item);
        } catch (e) {
            return false;
        }

        if (typeof item === "object" && item !== null) {
            return true;
        }

        return false;
    },
    validateIPAddress: (ipaddress) => {
        if (/^(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/.test(ipaddress)) {
            return (true);
        }
        return (false);
    },
    tableRender: (data, columnsLayout = null, title = null) => {
        let tableEntries = data.length;
        if (data.length > 0) {
            const temp = [];
            data[0].forEach(item => {
                temp.push(fonts.text(item));
            });
            data[0] = temp;
            tableEntries = tableEntries - 1;
        }
        const tableConfig = {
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
                    width: 20,
                    alignment: 'left'
                },
                {
                    width: 20,
                    alignment: 'left'
                }

            ]
        };
        if (columnsLayout) {
            tableConfig.columns = columnsLayout.columns;
        }
        console.log("\n");
        if (title) {
            console.log(`${fonts.text(title)} : ${tableEntries}`);
            console.log("\n");
        }
        console.log(table(data, tableConfig));
        console.log("\n");
    },
    getClusterTable: (done) => {
        pool.getConnection(function (err, connection) {
            connection.query(`SELECT * FROM ${COMMON_CONST.CLUSTER_TABLE}`, (error, results, fields) => {
                connection.destroy();
                return done(error, results, fields);
            });
        });
    },
    getClusterFromIP: (ip, done) => {
        pool.getConnection(function (err, connection) {
            connection.query(`SELECT * FROM ${COMMON_CONST.CLUSTER_TABLE} WHERE ip='${ip}'`, (error, results, fields) => {
                connection.destroy();
                return done(error, results, fields);
            });
        });
    },
    getIPFromTag: (tag, done) => {
        pool.getConnection(function (err, connection) {
            connection.query(`SELECT * FROM ${COMMON_CONST.CLUSTER_TABLE} WHERE tag LIKE '%${tag}%'`, (error, results, fields) => {
                connection.destroy();
                return done(error, results, fields);
            });
        });
    },
    deleteClusterFromIP: (ip, done) => {
        pool.getConnection(function (err, connection) {
            connection.query(`DELETE FROM ${COMMON_CONST.CLUSTER_TABLE} WHERE ip='${ip}'`, (error, results, fields) => {
                connection.destroy();
                return done(error, results, fields);
            });
        });
    },
    addClusterRow: (dataArray, done) => {
        pool.getConnection(function (err, connection) {
            let values = [dataArray];
            const query = `INSERT INTO ${COMMON_CONST.CLUSTER_TABLE} (ip, owner, type, tag) VALUES ?;`;
            connection.query(query, [values], (error, results, fields) => {
                connection.destroy();
                return done(error, results, fields);
            });
        });
    }
};
