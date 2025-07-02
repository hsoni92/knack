import sqlite3pkg from 'sqlite3';
const sqlite3 = sqlite3pkg.verbose();
import crypto from 'crypto';
import chalk from 'chalk';
import { decryptJSON } from './crypto-util.js';
import { extend, get, isNaN, isString, isObject, isArray } from 'lodash-es';
import ping from 'ping';
import { table, getBorderCharacters } from 'table';
import { fileURLToPath } from 'url';
import readline from 'readline';
import fs from 'fs';
import path from 'path';

// Convert __filename equivalent for ES modules
const __filename = fileURLToPath(import.meta.url);

// Paths
const file_path = __filename;
const app_util_path = file_path.replace('app_util/common.js', 'app_util');
const db_path = file_path.replace('app_util/common.js', 'config/hshell.db');
const config_path = file_path.replace('app_util/common.js', 'local-config.json');
const file_storage_path = file_path.replace('app_util/common.js', 'file_storage');
const key_storage_path = path.join(file_storage_path, 'key');
const jsondb_path = path.join(file_storage_path, 'jsondb');
const cache_path = path.join(file_storage_path, 'cache');

// Load config manually using fs
const configRaw = fs.readFileSync(config_path, 'utf-8');
export const config = JSON.parse(configRaw);

export const paths = {
  app_util: app_util_path,
  file_storage: file_storage_path,
  key_storage: key_storage_path,
  jsondb: jsondb_path,
  cache: cache_path,
};

export const isRemoteDBEnabled = get(config, 'switches.use_remote_cluster_db', false);

// Open SQLite DB
export const pool = new sqlite3.Database(db_path, sqlite3.OPEN_READWRITE);

export const CONST = {
  CLUSTER_TABLE: 'hshell_cluster',
  CACHE_TABLE: 'cache',
  TF: "yyyy-MM-dd'T'HH:mm:ssZ",
  ARTEMIS_CACHE_THRESHOLD_MINUTES: 0
};

export const COLORS = {
  CYAN: { r: 128, g: 222, b: 255 },
  GRAY: { r: 119, g: 136, b: 153 },
  WHITE: { r: 255, g: 255, b: 255 },
  GREEN: { r: 118, g: 255, b: 3 },
  YELLOW: { r: 255, g: 202, b: 40 },
  RED: { r: 244, g: 67, b: 54 }
};

export const dateDiffMinutes = (dt2, dt1 = new Date().getTime(CONST.TF)) => {
  let diff = (dt2 - dt1) / 1000;
  diff /= 60;
  return Math.abs(Math.round(diff));
};

export const capitalizeWords = (str) => {
  if (!str) return str;
  const words = str.toLowerCase().split(' ');
  for (let i = 0; i < words.length; i++) {
    words[i] = words[i].charAt(0).toUpperCase() + words[i].slice(1);
  }
  return words.join(' ');
};

export const fonts = {
  text: (text, color = 'WHITE') => {
    let { r, g, b } = (COLORS.hasOwnProperty(color))
      ? COLORS[color]
      : COLORS.WHITE;
    return chalk.bold.rgb(r, g, b)(text);
  }
};

export const renderProgress = (percent = 0) => {
  const step = 5;
  const progressArray = [];
  const symbl = '|';
  const totalSteps = Math.ceil(100 / step);
  const drawSteps = Math.ceil(percent / step);
  for (let index = 0; index < totalSteps; index++) {
    if (index <= drawSteps) {
      progressArray.push(fonts.text(symbl, 'GREEN'));
    } else {
      progressArray.push(fonts.text(symbl, 'GRAY'));
    }
  }
  return `${progressArray.join('')}`;
};

export const renderProgressMeter = (percent = 0) => {
  let color = 'GREEN';
  if (percent > 50) {
    color = 'YELLOW';
  }
  if (percent > 80) {
    color = 'RED';
  }
  const step = 5;
  const progressArray = [];
  const symbl = '|';
  const totalSteps = Math.ceil(100 / step);
  const drawSteps = Math.ceil(percent / step);
  for (let index = 0; index < totalSteps; index++) {
    if (index <= drawSteps) {
      progressArray.push(fonts.text(symbl, color));
    } else {
      progressArray.push(fonts.text(symbl, 'GRAY'));
    }
  }
  return `${progressArray.join('')}`;
};

export const sqliteCreateTable = (tableName, fieldArray) => {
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
      });
    });
  });
};

export const sqliteAllRows = (tableName, done) => {
  const query = `SELECT * FROM ${tableName}`;
  pool.serialize(() => {
    pool.all(query, function cb(err, rows) {
      return done(err, rows, {});
    });
  });
};

export const sqliteAddRow = (dataArray, fieldArray, tableName) => {
  return new Promise((resolve, reject) => {
    let filedsJoined = fieldArray.map((item) => `${item}`).join(',');
    let valuesJoined = dataArray.map((item) => `'${item}'`).join(',');
    const querySQLITE = `INSERT INTO ${tableName} (${filedsJoined}) VALUES (${valuesJoined});`;
    pool.serialize(() => {
      pool.run(querySQLITE, function (err, rows) {
        rows = extend(rows, { affectedRows: this.changes });
        resolve(rows);
      });
    });
  });
};

export const sqliteAddRowOverwrite = async (dataArray, fieldArray, tableName, where) => {
  let result = await sqliteAddRow(dataArray, fieldArray, tableName);
  const affectedRows = get(result, 'affectedRows', null);
  if (!affectedRows) {
    const slicedDataArray = dataArray.slice(1);
    const slicedFieldArray = fieldArray.slice(1);
    let updatePairs = slicedFieldArray.map(item => {
      return `${item} = ?`;
    });
    updatePairs = updatePairs.join(', ');
    result = await sqliteUpdateRow(updatePairs, dataArray[0], slicedDataArray, tableName);
  }
  return result;
};

export const sqliteRemoveRow = (where, tableName) => {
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

export const sqliteUpdateRow = (updatePairs, id, dataArr, tableName) => {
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

export const sqliteGetRow = (where = '', tableName) => {
  return new Promise((resolve, reject) => {
    const query = `SELECT * FROM ${tableName} ${where}`;
    pool.serialize(() => {
      pool.all(query, function cb(err, rows) {
        if (err) {
          reject(err);
        }
        resolve(rows);
      });
    });
  });
};

export const hash = data => crypto.createHash('md5').update(data).digest("hex");

export const statusIcon = (isReachable) => {
  const SYMBOL_DOT = '\u2022';
  return isReachable
    ? `${fonts.text(SYMBOL_DOT, 'GREEN')}`
    : `${fonts.text(SYMBOL_DOT, 'RED')}`;
};

export const isHostReachable = async (host = '8.8.8.8') => {
  const response = await ping.promise.probe(host);
  return response.alive;
};

export const isJson = (item) => {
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
};

export const csvToJSON = (csv) => {
  if (!csv) {
    return [];
  }
  if (csv.length > 2) {
    const keys = csv[0];
    let data = csv.slice(1);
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
};

export const validateIPAddress = (ipaddress) => {
  if (/^(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/.test(ipaddress)) {
    return true;
  }
  return false;
};

export const tableRender = (data, columnsLayout = null, title = null) => {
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
    border: getBorderCharacters('void'),
    drawHorizontalLine: () => false,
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
    console.log(`${fonts.text(title)} ${fonts.text('|', 'GRAY')} Showing ${tableEntries} items`);
    console.log("\n");
  }
  console.log(table(data, tableConfig));
  console.log("\n");
};

export const getClusterTable = (done) => {
  sqliteAllRows(CONST.CLUSTER_TABLE, done);
};

export const getClusterFromIP = async (ip, done) => {
  const response = await sqliteGetRow(`WHERE ip='${ip}'`, CONST.CLUSTER_TABLE, done);
  return response;
};

export const getIPFromTag = (tag, done) => {
  sqliteGetRow(`WHERE tag LIKE '%${tag}%'`, CONST.CLUSTER_TABLE, done);
};

export const deleteClusterFromIP = (ip, done) => {
  sqliteRemoveRow(`ip='${ip}'`, CONST.CLUSTER_TABLE, done);
};

export const addClusterRow = (dataArray, done) => {
  sqliteAddRow(dataArray, ['ip', 'owner', 'type', 'tag'], CONST.CLUSTER_TABLE, done);
};

export const cacheResponse = async (id, response) => {
  const fields = ['id', 'response', 'timestamp'];
  const timestamp = new Date().getTime(CONST.TF);
  response = JSON.stringify(response);
  await sqliteCreateTable(CONST.CACHE_TABLE, fields);
  await sqliteAddRowOverwrite([id, response, timestamp], fields, CONST.CACHE_TABLE, 'id = ?');
};

export const retrieveCacheResponse = async (id) => {
  const response = await sqliteGetRow(`WHERE id='${id}'`, CONST.CACHE_TABLE);
  const cachedTimestamp = response[0].timestamp;
  const minutes = dateDiffMinutes(cachedTimestamp);
  if (minutes > CONST.ARTEMIS_CACHE_THRESHOLD_MINUTES) {
    throw new Error(`Cache expired: Max age allowed ${CONST.ARTEMIS_CACHE_THRESHOLD_MINUTES} minute(s), cache age: ${minutes} minute(s)`);
  }
  return response;
};

export const bytesToGB = (bytes) => {
  if (typeof bytes === 'bigint') {
    const gb = bytes / BigInt(Math.pow(1024, 3));
    return parseFloat(gb);
  }
  const gb = bytes / Math.pow(1024, 3);
  return parseFloat(gb.toFixed(2));
};

export const megabytesToGB = (megabytes) => {
  const bytes = megabytes * Math.pow(1024, 2);
  const gb = bytes / Math.pow(1024, 3);
  return parseFloat(gb.toFixed(2));
};

export const sizeRange = (input) => {
  if (input > 49.0) return 'XXL';
  if (input > 19.9) return 'XL';
  if (input > 9.9) return 'L';
  if (input > 4.9) return 'M';
  if (input > 1.9) return 'S';
  if (input > 0.9) return 'XS';
  return 'XXS';
};

export const getFileExtension = (filePath) => {
  const filename = filePath.split('/').pop();
  const extension = filename.split('.').pop();
  return extension;
};

export const getReadableFileSize = (fileSizeInBytes) => {
  if (fileSizeInBytes === 0 || fileSizeInBytes === 0n || isNaN(fileSizeInBytes)) {
    return '0 kB';
  }
  const byteUnits = [' kB', ' MB', ' GB', ' TB', 'PB', 'EB', 'ZB', 'YB'];
  let i = -1;
  let fileSize = parseFloat(fileSizeInBytes);
  while (fileSize >= 1024) {
    fileSize /= 1024;
    i++;
  }
  if (!byteUnits[i]) {
    byteUnits[i] = ' B';
  }
  return `${fileSize.toFixed(1)}${byteUnits[i]}`;
};

export const getFormattedTimestamp = () => {
  const currentDate = new Date();
  const timestamp = currentDate.toISOString()
    .replace(/[-:T.]/g, '')
    .substr(0, 14)
    .replace(/(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/, '$1-$2-$3-$4-$5-$6');
  return timestamp;
};

export const getRandomNumber = (min, max) => {
  const randomDecimal = Math.random();
  const randomInRange = min + randomDecimal * (max - min);
  return Math.floor(randomInRange);
};

export const ensureEmailSuffix = (email) => (email.includes('@') ? email : email + '@icarus.app');

export const isValidJSON = (obj) => {
  if (isString(obj)) {
    try {
      JSON.parse(obj);
      return true;
    } catch (e) {
      console.log('error string case', e, '\n', obj);
      return false;
    }
  } else if (isObject(obj) && !isArray(obj)) {
    try {
      JSON.stringify(obj);
      return true;
    } catch (e) {
      console.log('error obj case', e);
      return false;
    }
  }
  return false;
};

export const parseJSON = (input) => {
  if (isString(input)) {
    try {
      return JSON.parse(input);
    } catch (e) {
      return {};
    }
  } else if (isObject(input) && !isArray(input)) {
    return input;
  } else {
    return {};
  }
};

export const getDefaultUserSchema = () => {
  const key = {
    iv: 'I6CrKxJYGdCCeqccBhsrCw==',
    ciphertext: 'Vhgq2itL8G3d0WxccBZY3fS/rDi3WFhjoMVy3RtnmrZ5m3DIoMIV6zOtFpjiCXOay7O2xDpEO4Kg+J5Gkgwhzq/gFWdzxXXCPA0h1pBmzS63ryUgCfkmyFIbZVpHVq7DkLCp36lxpOdPiS9/swbGg9KDKKkw/s1+QPnn4LqWFVHBrhS3GU9yrZ8i02FAV2cqKsGH7IdG2XwMgmLNIb32zRlSIWDyJjKaySi0EXq1egTvyZo2Tuk/M2rCimcOVG/zkWVd7qrwqF97bJGmuuxdTIS6syIKJKYOiqC6w8yyYEQRMJbT4kjYBPcJ0sNzJwB8oSSprcjmokwpOJ+Z7vs8QJu3H4Au4sKoSanPekhmJCHuybH/7vBqAjEynQC3vZJXlA3htDjhcRdosDHXH2TsuwoQRWI70yaGW6HYnoRyYbYmkEmYw8qYzaw4juluI0PWxBq6SrlE6tXHRW2MZNXQmvE5A5ZNlD8NC6iIBHkJ4ecbiYVeOjtQLsUjEfsw2e+OQbeAMQx0HGfLBihenSOrc+wvO1yUqUia7chRcDmIqwz6k7a6JE5qSjEwk1lKU375+8F55YnXEkoqxFd4oW4eWeaSUAA0elRa2YLy4FzdVTsg9AXkYg9Ee0JG9evGuL7uUu6YytpmyFHiVwlIR32EIU9mWQ3xOlg2qp6sVxViuWFxTZNV/x0LNVLdpOjStjWpr6SjhNNFoAMa3KJHzflcpN592SApO79CIutubYfvFbi6L5KNrok1urAlJz1xMJIEqlbLf90J1tZBzNub2a1/18jmEMeP3bs4e+0P6VcEJyfSSaCnRZldsSjbbA17C3IEv6lb3VgGVn/VTlW49SgtLLvhc76oCw9/Q7wT4DOfsHDXXXoVOz9pveWwCaBszxkw4LevbZTogRTo5tCKoZIQ4Q8gREXle0xNss/Y/kPc/sMpED63EDJ/GA00r8wms2QCbV5pFpjl9C8zu8nwZ271nzdfavHfNGdwYr4KcTB2GKHm4BWovT1qRjyDvX5RpUvvUh9KBtg8dSOCsFv+GvX2kMmplZG9x/+fvn8Bt7CILxR3dJe37Mev+DrBrbpmOO71OgXgcOLmqkPZ3bPcXFv62OuvHrZcbvLpX/Bujc67D/YUl1ZKjUmehAKm2ZIAWPf9JFJFJ2sWHqA4RKjb/Igu+DsBCGbGMMLXiVBIh5ODZGq3kpZAV6zng/wGPz6pBmTLE+E8PNP8OZpp4ktUIg3Cg/yu1x98vGH8Fdoa49ZRSAwCXseuWUpqpPgLNq3wz2do1UFygOEhN4pcvl/q9TmwFoLEXBny9NbyxhiroUQ+f28ulAwBP+dnq/BGuZWuW2zHecp8m+dzvC1LppMpmJejhdFCO/ZJn+TZCeXafbiRyCpvD6WQqKx2N1AfhDlvqYhKkxFj8a4puTHE6wb3ShnK8JQSJVia3HeNEBB4BuHayIWKok3CDJLymIQ7C3kLORJhnvbRElzENUyiHsOpocXRFmAxbxo1WuIyn6NyOwQFDGNQGrNbCy0qEWvL/yWoW/zVKcUUvuuR9IuuuIhHMmH/Gw==',
    hash: 'b90771e86d16bfaa838e7d8303fcff6a8debae6c353a2a17f6b3ae56ab2adc00'
  };
  return decryptJSON(key, 'default');
};

export const readlineInstance = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

export const absolutePath = (relativePath) => {
  return path.resolve(path.dirname(__filename), relativePath);
};

export const classifyByMimeType = (MimeType = '') => {
  const type = MimeType.toLowerCase().split(';')[0].trim(); // remove charset, etc.

  if (!type) return 'unknown';

  if (type.startsWith('image/')) return 'image';
  if (type.startsWith('audio/')) return 'audio';
  if (type.startsWith('video/')) return 'video';
  if (type.startsWith('text/')) {
    if (
      ['text/css', 'text/html', 'text/javascript', 'text/x-python', 'text/x-c', 'text/x-c++src'].includes(type)
    ) {
      return 'code';
    }
    return 'text';
  }

  if (type.startsWith('application/')) {
    if (
      [
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.ms-powerpoint',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      ].includes(type)
    ) {
      return 'document';
    }

    if (
      [
        'application/zip',
        'application/x-rar-compressed',
        'application/x-7z-compressed',
        'application/x-tar',
        'application/x-bzip2',
        'application/x-gzip'
      ].includes(type)
    ) {
      return 'archive';
    }

    if (
      [
        'application/javascript',
        'application/x-python-code',
        'application/x-sh',
        'application/x-httpd-php',
        'application/json'
      ].includes(type)
    ) {
      return 'code';
    }

    if (
      [
        'application/vnd.debian.binary-package',
        'application/x-msdownload',
        'application/x-executable',
        'application/x-dosexec'
      ].includes(type)
    ) {
      return 'executable';
    }

    return 'application'; // fallback for unknown app types
  }

  if (type.startsWith('font/')) return 'font';
  if (type.startsWith('inode/')) return 'directory';
  if (type === 'application/octet-stream') return 'binary';

  return 'unknown';
};

