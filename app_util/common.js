const mysql = require('mysql');
const sqlite3 = require('sqlite3').verbose();
const chalk = require('chalk');
const _ = require('lodash');
const ping = require('ping');
const axios = require('axios');
const qs = require('qs');
const { table, getBorderCharacters } = require('table');
const { keyBy } = require('lodash');

const file_path = __filename;
db_path = file_path.replace('app_util/common.js', 'config/hshell.db');
config_path = file_path.replace('app_util/common.js', 'local-config.json');
config = require(config_path);
const isRemoteDBEnabled = _.get(config, 'switches.use_remote_cluster_db', false);
let pool = null;

if (isRemoteDBEnabled) {
    pool = mysql.createPool({
        host: 'db4free.net',
        user: 'freedbtech_hsoni',
        password: 'jonathandavis',
        database: 'freedbtech_hsoni'
    });
} else {
    pool = new sqlite3.Database(db_path, sqlite3.OPEN_READWRITE);
}

const artemisAction = async (body) => {
    const BASE_URL = _.get(config, 'artemis.endpoint', '');
    try {
        const res = await axios.post(`${BASE_URL}`, qs.stringify(body));
        const data = _.get(res, 'data', {});

        return {
            data,
        };
    } catch (e) {
        // console.error(e);
        return {
            data: {
                status: "failed",
                message: `Endpoint exception: ${BASE_URL}`,
                error: e
            }
        };
    }
};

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
    isRemoteDBEnabled,
    isHostReachable: async (host) => {
        const response = await ping.promise.probe(host, isAlive => {
            return isAlive;
        });
        return response.alive;
    },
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
        const query = `SELECT * FROM ${COMMON_CONST.CLUSTER_TABLE}`;
        if (isRemoteDBEnabled) {
            pool.getConnection(function (err, connection) {
                connection.query(query, (error, results, fields) => {
                    connection.destroy();
                    return done(error, results, fields);
                });
            });
        } else {
            pool.serialize(() => {
                pool.all(query, function cb(err, rows) {
                    pool.close();
                    return done(err, rows, {});
                });
            });
        }
    },
    getClusterFromIP: (ip, done) => {
        const query = `SELECT * FROM ${COMMON_CONST.CLUSTER_TABLE} WHERE ip='${ip}'`;
        if (isRemoteDBEnabled) {
            pool.getConnection(function (err, connection) {
                connection.query(query, (error, results, fields) => {
                    connection.destroy();
                    return done(error, results, fields);
                });
            });
        } else {
            pool.serialize(() => {
                pool.all(query, function cb(err, rows) {
                    pool.close();
                    return done(err, rows, {});
                });
            });
        }
    },
    getIPFromTag: (tag, done) => {
        const query = `SELECT * FROM ${COMMON_CONST.CLUSTER_TABLE} WHERE tag LIKE '%${tag}%'`;
        if (isRemoteDBEnabled) {
            pool.getConnection(function (err, connection) {
                connection.query(query, (error, results, fields) => {
                    connection.destroy();
                    return done(error, results, fields);
                });
            });
        } else {
            pool.serialize(() => {
                pool.all(query, function cb(err, rows) {
                    pool.close();
                    return done(err, rows, {});
                });
            });
        }
    },
    deleteClusterFromIP: (ip, done) => {
        const query = `DELETE FROM ${COMMON_CONST.CLUSTER_TABLE} WHERE ip='${ip}'`;
        if (isRemoteDBEnabled) {
            pool.getConnection(function (err, connection) {
                connection.query(query, (error, results, fields) => {
                    connection.destroy();
                    return done(error, results, fields);
                });
            });
        } else {
            pool.serialize(() => {
                pool.run(query, function cb(err, rows) {
                    rows = _.extend(rows, { affectedRows: this.changes });
                    return done(err, rows, {});
                });
            });
        }
    },
    addClusterRow: (dataArray, done) => {
        const values = [dataArray];
        const query = `INSERT INTO ${COMMON_CONST.CLUSTER_TABLE} (ip, owner, type, tag) VALUES ?;`;
        let placeholders = dataArray.map((item) => `'${item}'`).join(',');
        const querySQLITE = `INSERT INTO ${COMMON_CONST.CLUSTER_TABLE} (ip, owner, type, tag) VALUES (${placeholders});`;
        if (isRemoteDBEnabled) {
            pool.getConnection(function (err, connection) {
                connection.query(query, [values], (error, results, fields) => {
                    connection.destroy();
                    return done(error, results, fields);
                });
            });
        } else {
            pool.serialize(() => {
                pool.run(querySQLITE, function cb(err, rows) {
                    rows = _.extend(rows, { affectedRows: this.changes });
                    return done(err, rows, {});
                });
            });
        }
    },
    artemisActionDirect: async (action, option = null) => {
        const username = _.get(config, 'artemis.username', '');
        const password = _.get(config, 'artemis.password', '');
        let body = { action, username, password };
        if (option !== null) {
            body = _.extend(body, option);
        }
        const response = await artemisAction(body);
        return (response);
    },
    getReadableFileSize: (fileSizeInBytes) => {
        if (fileSizeInBytes === 0) {
            return '0 kB';
        }
        var i = -1;
        var byteUnits = [' kB', ' MB', ' GB', ' TB', 'PB', 'EB', 'ZB', 'YB'];
        do {
          fileSizeInBytes /= 1024;
          i++;
        } while (fileSizeInBytes > 1024);

        return Math.max(fileSizeInBytes, 0.1).toFixed(1) + byteUnits[i];
    }
};
