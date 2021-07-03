const mysql = require('mysql');
const chalk = require('chalk');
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
    CYAN: { r: 128, g: 222, b: 255 }
}

function fontTile(text, rgb = []) {
    let { r, g, b } = COLORS.CYAN;
    if (rgb.length !== 0) {
        r = rgb[0];
        g = rgb[1];
        b = rgb[2];
    }
    return chalk.bold.rgb(r, g, b)(text);
};

module.exports = {
    fontTile,
    pool,
    validateIPAddress: (ipaddress) => {
        if (/^(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/.test(ipaddress)) {
            return (true);
        }
        return (false);
    },
    tableRender: (data, columnsLayout = null, title = null) => {
        let tableEntries = data.length;
        if (data.length > 0) {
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
                    width: 10,
                    alignment: 'center'
                },
                {
                    width: 10,
                    alignment: 'center'
                }

            ]
        };
        if (columnsLayout) {
            tableConfig.columns = columnsLayout.columns;
        }
        console.log("\n");
        if (title) {
            console.log(`${fontTile(title)} : ${tableEntries}`);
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
