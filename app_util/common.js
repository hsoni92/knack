const mysql = require('mysql');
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

module.exports = {
    pool,
    validateIPAddress: (ipaddress) => {
        if (/^(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/.test(ipaddress)) {
            return (true);
        }
        return (false);
    },
    tableRender: (data, columnsLayout = null) => {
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
        console.log(table(data, tableConfig));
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
