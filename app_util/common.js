const sqlite3 = require('sqlite3').verbose();
const chalk = require('chalk');
const { extend, get } = require('lodash');
const ping = require('ping');
const axios = require('axios');
const qs = require('qs');
const { table, getBorderCharacters } = require('table');
const { keyBy } = require('lodash');

const file_path = __filename;
db_path = file_path.replace('app_util/common.js', 'config/hshell.db');
config_path = file_path.replace('app_util/common.js', 'local-config.json');
config = require(config_path);
const isRemoteDBEnabled = get(config, 'switches.use_remote_cluster_db', false);
let pool = new sqlite3.Database(db_path, sqlite3.OPEN_READWRITE);

const CONST = {
    CLUSTER_TABLE: 'hshell_cluster',
    CACHE_TABLE: 'cache',
    TF: "yyyy-MM-dd'T'HH:mm:ssZ",
    ARTEMIS_CACHE_THRESHOLD_MINUTES: 10
};

const COLORS = {
    CYAN: { r: 128, g: 222, b: 255 },
    GRAY: { r: 119, g: 136, b: 153 },
    WHITE: { r: 255, g: 255, b: 255 },
    GREEN: { r: 118, g: 255, b: 3 },
    YELLOW: { r: 255, g: 202, b: 40 },
    RED: { r: 244, g: 67, b: 54 }
}

const dateDiffMinutes = (dt2, dt1 = new Date().getTime(CONST.TF)) => {
  let diff =(dt2 - dt1) / 1000;
  diff /= 60;
  return Math.abs(Math.round(diff));
}

const fonts = {
    text: (text, color = 'CYAN') => {
        let { r, g, b } = (COLORS.hasOwnProperty(color))
            ? COLORS[color]
            : COLORS.WHITE;
        return chalk.bold.rgb(r, g, b)(text);
    }
}

const sqliteCreateTable = (tableName, fieldArray) => {
    return new Promise((resolve, reject) => {
        let filedsJoined = fieldArray.map((item) => {
            if (item === 'id') {
                return `${item} VARCHAR(100) NOT NULL PRIMARY KEY`;
            }
            return `${item} VARCHAR(300)`;
        });
        filedsJoined = filedsJoined.join(', ');
        const query = `CREATE TABLE IF NOT EXISTS ${tableName} ( ${filedsJoined} )`;
        pool.serialize(() => {
            pool.all(query, function cb(err, rows) {
                resolve(rows);
                if (err) {
                    reject(err);
                }
                // pool.close();
            });
        });
    });
}

const sqliteAllRows = (tableName, done) => {
    const query = `SELECT * FROM ${tableName}`;
    pool.serialize(() => {
        pool.all(query, function cb(err, rows) {
            // pool.close();
            return done(err, rows, {});
        });
    });
};

const sqliteAddRow = (dataArray, fieldArray, tableName) => {
    return new Promise((resolve, reject) => {
        let filedsJoined = fieldArray.map((item) => `'${item}'`).join(',');
        let valuesJoined = dataArray.map((item) => `'${item}'`).join(',');
        const querySQLITE = `INSERT INTO ${tableName} (${filedsJoined}) VALUES (${valuesJoined});`;
        pool.serialize(() => {
            pool.run(querySQLITE, (err, rows) => {
                rows = extend(rows, { affectedRows: this.changes });
                resolve(rows);
            });
        });
    });
};

const sqliteAddRowOverwrite = async (dataArray, fieldArray, tableName, where) => {
    let result = await sqliteAddRow(dataArray, fieldArray, tableName);
    const affectedRows = get(result, 'affectedRows', null);
    if (!affectedRows) {
        const slicedDataArray = dataArray.slice(1,);
        const slicedFieldArray = fieldArray.slice(1,);
        let updatePairs = slicedFieldArray.map(item => {
          return `${item} = ?`;
        });
        updatePairs = updatePairs.join(', ');
        result = await sqliteUpdateRow(updatePairs, dataArray[0], slicedDataArray, tableName);
    }
    return result;
};

const sqliteRemoveRow = (where, tableName) => {
    return new Promise((resolve, reject) => {
        const query = `DELETE FROM ${tableName} WHERE ${where}`;
        pool.serialize(() => {
            pool.run(query, function cb(err, rows) {
                if (err) {
                    reject(err);
                }
                rows = extend(rows, { affectedRows: this.changes });
                resolve(rows);
            });
        });
    });
};

const sqliteUpdateRow = (updatePairs, id, dataArr, tableName) => {
    return new Promise((resolve, reject) => {
        const query = `UPDATE ${tableName} SET ${updatePairs} WHERE id = ?`;
        pool.serialize(() => {
            pool.run(query, [...dataArr, id], function cb(err, rows) {
                if (err) {
                    reject(err);
                }
                rows = extend(rows, { affectedRows: this.changes });
                resolve(rows);
            });
        });
    });
};

const sqliteGetRow = (where='', tableName) => {
    return new Promise((resolve, reject) => {
        const query = `SELECT * FROM ${tableName} ${where}`;
        pool.serialize(() => {
            pool.all(query, function cb(err, rows) {
                // pool.close();
                if (err) {
                    reject(err);
                }
                resolve(rows);
            });
        });
    });
};

module.exports = {
    fonts,
    pool,
    isRemoteDBEnabled,
    isHostReachable: async (host = '8.8.8.8') => {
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
    csvToJSON: (csv) => {
        if (!csv) {
            return [];
        }
        if (csv.length > 2) {
            const keys = csv[0];
            let data = csv.slice(1,);
            data = data.map(item => {
                let obj = {};
                keys.forEach((key, index) => {
                    obj[key] = item[index];
                });
                return obj;
            });
            return data;
        }
        return [];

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
    sqliteCreateTable,
    sqliteAllRows,
    sqliteAddRow,
    sqliteRemoveRow,
    sqliteGetRow,
    getClusterTable: (done) => {
        sqliteAllRows(CONST.CLUSTER_TABLE, done);
    },
    getClusterFromIP: async (ip, done) => {
        const response = await sqliteGetRow(`WHERE ip='${ip}'`, CONST.CLUSTER_TABLE, done);
        return response;
    },
    getIPFromTag: (tag, done) => {
        sqliteGetRow(`WHERE tag LIKE '%${tag}%'`, CONST.CLUSTER_TABLE, done);
    },
    deleteClusterFromIP: (ip, done) => {
        sqliteRemoveRow(`ip='${ip}'`, CONST.CLUSTER_TABLE, done);
    },
    addClusterRow: (dataArray, done) => {
        sqliteAddRow(dataArray, ['ip', 'owner', 'type', 'tag'], CONST.CLUSTER_TABLE, done);
    },
    cacheResponse: async (id, response) => {
        const fields = ['id', 'response', 'timestamp'];
        const timestamp = new Date().getTime(CONST.TF);
        response = JSON.stringify(response);
        await sqliteCreateTable(CONST.CACHE_TABLE, fields);
        await sqliteAddRowOverwrite([id, response, timestamp], fields, CONST.CACHE_TABLE, `id = ?`);
    },
    retrieveCacheResponse: async (id) => {
        const response = await sqliteGetRow(`WHERE id='${id}'`, CONST.CACHE_TABLE);
        const cachedTimestamp = response[0].timestamp;
        const minutes = dateDiffMinutes(cachedTimestamp);
        if (minutes > CONST.ARTEMIS_CACHE_THRESHOLD_MINUTES) {
            throw `Cache expired: Max age allowed ${CONST.ARTEMIS_CACHE_THRESHOLD_MINUTES} minute(s), cache age: ${minutes} minute(s)`;
        }
        return response;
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
