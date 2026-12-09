import dotenv from 'dotenv';
import crypto from 'crypto';
import chalk from 'chalk';
import { promisify } from 'util';
import { isNaN, isString, isObject, isArray, get, set } from 'lodash-es';
import ping from 'ping';
import { table, getBorderCharacters } from 'table';
import { fileURLToPath } from 'url';
import readline from 'readline';
import fs from 'fs-extra';
import path from 'path';
import os from 'os';
import { spawn } from 'child_process';
import { execa } from 'execa';
import stripAnsi from 'strip-ansi';
import {
  formatProgressMeter as brandFormatProgressMeter,
  formatStatusIcon as brandFormatStatusIcon,
} from './theme/knack-brand.js';

/** Dedicated PM2 state dir for Knack (tunnels). Override with KNACK_PM2_HOME. */
export const getKnackPm2Home = () =>
  process.env.KNACK_PM2_HOME || path.join(os.homedir(), '.knack', 'pm2');

// Must be set before the pm2 package loads (ESM hoists static imports).
process.env.PM2_HOME = getKnackPm2Home();

export const CONSTANTS = {
  HOST: 'localhost',
};

// Convert __filename equivalent for ES modules
const __filename = fileURLToPath(import.meta.url);

// Paths
const file_path = __filename;
const custom_bash_repo_path = file_path.replace('js/common.js', '');
const js_path = file_path.replace('js/common.js', 'js');
const env_path = file_path.replace('js/common.js', '.env');
const filesystem_path = file_path.replace('js/common.js', 'filesystem');
const key_storage_path = path.join(filesystem_path, 'key');
const jsondb_path = path.join(filesystem_path, 'jsondb');
const cache_path = path.join(filesystem_path, 'cache');
const backup_path = path.join(filesystem_path, 'backup');
const tasks_path = path.join(filesystem_path, 'tasks');
const kits_path = path.join(filesystem_path, 'kits');

export const jsonDatabases = {
  GIT_CREDENTIALS: 'git_credentials.json',
  CREDENTIALS: 'credentials.json',
  GITMAP: 'gitmap.json',
  HOSTS: 'hosts.json',
};

export const sensitiveFields = {
  [jsonDatabases.GIT_CREDENTIALS]: ['token'],
  [jsonDatabases.CREDENTIALS]: ['token', 'password', 'secret'],
  [jsonDatabases.HOSTS]: ['password', 'sshKey'],
}

// Load .env
dotenv.config({ path: env_path });

export const envJson = {
  USERNAME: process.env.USERNAME,
  CURRENT_BRANCH: process.env.CURRENT_BRANCH || 'main',
  BACKUP_REPO: process.env.BACKUP_REPO,
  BACKUP_ENC_KEY: process.env.BACKUP_ENC_KEY,
  BACKUP_GITHUB_EMAIL: process.env.BACKUP_GITHUB_EMAIL,
  BACKUP_TOKEN: process.env.BACKUP_TOKEN,
};

export const paths = {
  base: custom_bash_repo_path,
  js: js_path,
  py: path.join(custom_bash_repo_path, 'py'),
  env: env_path,
  filesystem: filesystem_path,
  key_storage: key_storage_path,
  jsondb: jsondb_path,
  cache: cache_path,
  backup: backup_path,
  tasks: tasks_path,
  kits: kits_path,
};

/**
 * Run a Python file under `py/` via `uv run python <scriptRelativeToPy> ...args`.
 * @param {string} scriptRelativeToPy - Path relative to the py/ directory (e.g. tools/llm/inference.py)
 * @param {string[]} [args]
 * @param {import('execa').Options} [execaOptions] - Passed to execa (stdio, env, etc.)
 */
export async function runPyScript(scriptRelativeToPy, args = [], execaOptions = {}) {
  const cwd = paths.py;
  return execa('uv', ['run', 'python', scriptRelativeToPy, ...args], {
    cwd,
    stdio: 'inherit',
    ...execaOptions,
  });
}

export const CONST = {
  CLUSTER_TABLE: 'hshell_cluster',
  CACHE_TABLE: 'cache',
  TF: "yyyy-MM-dd'T'HH:mm:ssZ",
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
  text: (text, color = 'WHITE', bold = true) => {
    let { r, g, b } = COLORS.hasOwnProperty(color) ? COLORS[color] : COLORS.WHITE;
    const styled = chalk.rgb(r, g, b);
    return bold ? styled.bold(text) : styled(text);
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

export { brandFormatProgressMeter as formatProgressMeter, brandFormatStatusIcon as formatStatusIcon };

/** Brand-aligned usage bar (sync alias). */
export const renderProgressMeter = (percent = 0, options = {}) =>
  brandFormatProgressMeter(percent, { showPercent: options.showPercent ?? true, ...options });

export const hash = data => crypto.createHash('md5').update(data).digest("hex");

/** Brand-aligned status dot (sync alias). */
export const statusRender = (isOk, options = {}) => brandFormatStatusIcon(isOk, options);

const INTERNET_CACHE_TTL_MS = 60_000;

const getInternetCachePath = () =>
  path.join(paths.base, 'cache', 'internet-ok');

export const isHostReachable = async (host = '8.8.8.8') => {
  const cachePath = getInternetCachePath();
  try {
    if (await fs.pathExists(cachePath)) {
      const raw = await fs.readFile(cachePath, 'utf8');
      const ts = Number.parseInt(raw.trim(), 10);
      if (Number.isFinite(ts) && Date.now() - ts < INTERNET_CACHE_TTL_MS) {
        return true;
      }
    }
  } catch {
    /* ignore cache read errors */
  }

  const response = await ping.promise.probe(host);
  if (response.alive) {
    try {
      await fs.ensureDir(path.dirname(cachePath));
      await fs.writeFile(cachePath, String(Date.now()), 'utf8');
    } catch {
      /* ignore cache write errors */
    }
  }
  return response.alive;
};

export const validateIPAddress = (ipaddress) => {
  if (/^(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/.test(ipaddress)) {
    return true;
  }
  return false;
};


/**
 * Renders a table to the console using the provided data, title, and optional column layout.
 *
 * @param {Array<Object>} data - The data to display in the table. Each object represents a row.
 * @param {string|null} [title=null] - Optional title to display above the table.
 * @param {Object|null} [columnsLayout=null] - Optional configuration for table columns (e.g., width, alignment).
 *
 * @example
 * tableRender(
 *   [
 *     { name: 'Alice', age: 30 },
 *     { name: 'Bob', age: 25 }
 *   ],
 *   'User List',
 *   { columnDefault: { width: 15, alignment: 'center' } }
 * );
 *
 * tableRender(
 *   [
 *     { name: 'Alice', age: 30 },
 *     { name: 'Bob', age: 25 }
 *   ],
 *   'User List',
 *   {
        columns: [
          { width: 5, alignment: 'center' },  // Column 1
          { width: 30, alignment: 'left' },   // Column 2
          { width: 20, alignment: 'right' },  // Column 3
        ]
      }
 * );
 *
 * @example
 * tableRender(
 *   [],
 *   'Empty Table'
 * );
 */
const withColumnWidth = (col, fallbackWidth = 20) => {
  const width = col?.width ?? fallbackWidth;
  return {
    ...(col || {}),
    width,
  };
};

const truncateCell = (value, width) => {
  const str = String(value ?? '');
  if (width <= 0) return '';
  const visible = stripAnsi(str);
  if (visible.length <= width) return str;
  if (width === 1) return '…';
  return `${visible.slice(0, width - 1)}…`;
};

const resolveColumnWidth = (columns, index, fallbackWidth) => {
  if (Array.isArray(columns)) {
    return columns[index]?.width ?? fallbackWidth;
  }
  if (columns && typeof columns === 'object') {
    return columns[index]?.width ?? fallbackWidth;
  }
  return fallbackWidth;
};

/**
 * Premium list panel (Knack brand). Prefer over tableRender for CLI list commands.
 */
export { formatCliListPanel, formatCliPanel, printCliListPanel, printCliPanel } from './theme/knack-cli-panel.js';
export { printKnackCatalog, formatCatalogOutput } from './ui/catalog.js';

export const tableRender = (data = [], title = null, columnsLayout = null) => {
  if (!Array.isArray(data) || data.length === 0) {
    console.log(fonts.text('No data to display.'));
    return;
  }

  const headers = Object.keys(data[0]);
  const layout = columnsLayout || {};
  const columnDefault = withColumnWidth(
    { width: 20, alignment: 'left', ...(layout.columnDefault || {}) },
    20,
  );
  const defaultWidth = columnDefault.width;

  let columns = layout.columns;
  if (Array.isArray(columns)) {
    columns = columns.map((col) => withColumnWidth(col, defaultWidth));
  } else if (columns && typeof columns === 'object') {
    columns = Object.fromEntries(
      Object.entries(columns).map(([key, col]) => [key, withColumnWidth(col, defaultWidth)]),
    );
  }

  const rows = data.map((item) =>
    headers.map((key, index) =>
      truncateCell(item[key], resolveColumnWidth(columns, index, defaultWidth)),
    ),
  );

  const tableData = [headers.map((h) => fonts.text(h))].concat(rows);

  const tableConfig = {
    border: getBorderCharacters('void'),
    drawHorizontalLine: () => false,
    ...layout,
    columnDefault,
    ...(columns !== undefined ? { columns } : {}),
  };

  if (title) {
    console.log(` ${fonts.text(title)} ${fonts.text('|', 'GRAY')} Showing ${data.length - 1} items\n`);
  }

  console.log(table(tableData, tableConfig));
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

export const safeJsonParse = (value) => {
  try {
    return JSON.parse(value);
  } catch (error) {
    return null;
  }
};

export const toAbsolutePath = (inputPath) => path.resolve(String(inputPath || '').trim());

let _readlineInstance = null;

/** Lazy readline — eager createInterface on import keeps one-shot CLI scripts alive on TTY stdin. */
export const readlineInstance = new Proxy(
  {},
  {
    get(_target, prop) {
      if (!_readlineInstance) {
        _readlineInstance = readline.createInterface({
          input: process.stdin,
          output: process.stdout,
        });
      }
      const value = _readlineInstance[prop];
      return typeof value === 'function' ? value.bind(_readlineInstance) : value;
    },
  },
);

export const promptInput = (question, { required = false } = {}) => {
  return new Promise((resolve) => {
    const ask = () => {
      readlineInstance.question(`${question}: `, (answer) => {
        const trimmed = answer.trim();
        if (required && !trimmed) {
          console.log('This field is required. Please try again.');
          return ask();
        }
        resolve(trimmed);
      });
    };
    ask();
  });
};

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

/**
 * Open a path or URL in the OS default application (browser for http(s)://file://, Finder/Explorer for paths, etc.).
 * Cross-platform: uses `open` on macOS, `xdg-open` on Linux, `start` via cmd on Windows.
 * Fire-and-forget — the child is detached so the caller can exit immediately.
 */
export const openPathInDefaultApp = (target) => {
  const platform = process.platform;
  let command;
  let args;
  if (platform === 'darwin') {
    command = 'open';
    args = [target];
  } else if (platform === 'win32') {
    command = 'cmd';
    args = ['/c', 'start', '""', target];
  } else {
    command = 'xdg-open';
    args = [target];
  }
  const child = spawn(command, args, { detached: true, stdio: 'ignore' });
  child.on('error', () => {});
  child.unref();
};

export const safeUnlinkSync = (filePath) => {
  const SAFE_BASE_DIR = path.resolve(paths.base);

  if (
    !filePath ||
    typeof filePath !== 'string' ||
    filePath.trim() === '' ||
    ['.', './', '/', path.sep].includes(filePath.trim())
  ) {
    throw new Error(`Refusing to delete unsafe or empty path: "${filePath}"`);
  }

  try {
    // Resolve to absolute path
    const resolvedPath = path.resolve(filePath);

    // Check that the file is inside the safe base directory
    if (!resolvedPath.startsWith(SAFE_BASE_DIR + path.sep)) {
      throw new Error(`Unsafe file path: ${resolvedPath} is outside of allowed directory`);
    }

    // Check file existence and type (must be a file)
    const stat = fs.statSync(resolvedPath);
    if (stat.isDirectory()) {
      fs.rmSync(resolvedPath, { recursive: true, force: true });
    } else {
      fs.unlinkSync(resolvedPath);
    }

  } catch (err) {
    // Handle errors gracefully or rethrow
    // For example, ignore if file not found, log others
    if (err.code === 'ENOENT') {
      // File doesn't exist — safe to ignore or log
      console.warn(`File not found: ${filePath}`);
    } else {
      // Other errors
      throw err;
    }
  }
};

/**
 * Safely move a file from srcPath to destPath within a specified safe base directory.
 *
 * @param {string} srcPath - The source file path.
 * @param {string} destPath - The destination file path.
 * @param {string} baseDir - The base directory within which both paths must reside.
 */
export const safeMoveSync = (srcPath, destPath, baseDir = os.homedir()) => {
  if (
    typeof srcPath !== 'string' ||
    typeof destPath !== 'string' ||
    typeof baseDir !== 'string' ||
    !srcPath.trim() ||
    !destPath.trim() ||
    !baseDir.trim()
  ) {
    throw new Error('Invalid input: srcPath, destPath, and baseDir must be non-empty strings');
  }

  const SAFE_BASE_DIR = path.resolve(baseDir);

  try {
    const resolvedSrcPath = path.resolve(srcPath);
    const resolvedDestPath = path.resolve(destPath);

    // Ensure both paths are within the safe base directory
    if (
      !resolvedSrcPath.startsWith(SAFE_BASE_DIR + path.sep) ||
      !resolvedDestPath.startsWith(SAFE_BASE_DIR + path.sep)
    ) {
      throw new Error(`Unsafe operation: Paths must be within ${SAFE_BASE_DIR}`);
    }

    // Check that source exists and is a file
    const stat = fs.statSync(resolvedSrcPath);
    if (!stat.isFile()) {
      throw new Error(`Source path is not a file: ${resolvedSrcPath}`);
    }

    // Ensure destination directory exists
    const destDir = path.dirname(resolvedDestPath);
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }

    // Perform the move (rename)
    fs.renameSync(resolvedSrcPath, resolvedDestPath);

  } catch (err) {
    if (err.code === 'ENOENT') {
      console.warn(`File not found: ${srcPath}`);
    } else {
      throw err;
    }
  }
};

export const getDirectorySize = async(dirPath) => {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    const sizes = await Promise.all(entries.map(async (entry) => {
        const fullPath = path.join(dirPath, entry.name);
        if (entry.isDirectory()) {
            return await getDirectorySize(fullPath); // Recurse
        } else if (entry.isFile()) {
            const fileStat = await fs.stat(fullPath);
            return fileStat.size;
        }
        return 0;
    }));
    return sizes.reduce((a, b) => a + b, 0);
};

export const listFiles = async (dir) => {
  const entries = await fs.readdir(dir);
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry);
    const stat = await fs.stat(fullPath);
    if (stat.isFile()) {
      files.push(fullPath);
    }
  }
  return files;
};

export const responseSchema = () => ({
  success: true,
  data: {},
  errors: [],
});

export const ensureKnackPm2Home = async () => {
  const home = getKnackPm2Home();
  await fs.ensureDir(home);
  process.env.PM2_HOME = home;
  return home;
};

const PM2_CONNECT_TIMEOUT_MS = Math.max(
  5000,
  Number.parseInt(process.env.KNACK_PM2_CONNECT_TIMEOUT_MS || '30000', 10) || 30_000,
);

let pm2ModulePromise = null;

/** Load pm2 after PM2_HOME is set (dynamic import so paths match Knack home). */
const loadPm2 = async () => {
  await ensureKnackPm2Home();
  if (!pm2ModulePromise) {
    pm2ModulePromise = import('pm2').then((mod) => mod.default);
  }
  return pm2ModulePromise;
};

/** Serialize connect/disconnect; PM2 programmatic API is not safe under concurrent connect. */
let pm2OpChain = Promise.resolve();

const pm2Run = async (fn) => {
  let release;
  const slot = new Promise((resolve) => {
    release = resolve;
  });
  const previous = pm2OpChain;
  pm2OpChain = slot;
  await previous.catch(() => {});

  try {
    const pm2 = await loadPm2();
    return await new Promise((resolve, reject) => {
      let settled = false;
      const finish = (err, result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (err) reject(err);
        else resolve(result);
      };

      const timer = setTimeout(() => {
        try {
          pm2.disconnect();
        } catch {
          /* ignore */
        }
        finish(
          new Error(
            `PM2 connect timed out after ${PM2_CONNECT_TIMEOUT_MS}ms (PM2_HOME=${getKnackPm2Home()}). ` +
              'Check the god daemon and rpc.sock under PM2_HOME'
          ),
        );
      }, PM2_CONNECT_TIMEOUT_MS);

      pm2.connect(async (err) => {
        if (err) {
          finish(err);
          return;
        }
        try {
          const result = await fn(pm2);
          pm2.disconnect();
          finish(null, result);
        } catch (runErr) {
          try {
            pm2.disconnect();
          } catch {
            /* ignore */
          }
          finish(runErr);
        }
      });
    });
  } finally {
    release();
  }
};

export const pm2Start = async (options) => {
  return pm2Run(async (pm2) => {
    const startAsync = promisify(pm2.start).bind(pm2);
    return await startAsync(options);
  });
};

/** Default PM2 fork options for Knack-managed apps (`knack-services` namespace). */
const KNACK_PM2_FORK_DEFAULTS = {
  autorestart: true,
  min_uptime: 10_000,
  max_restarts: 20,
  restart_delay: 2000,
};

export const pm2StartKnackService = async (options) => {
  return pm2Start({ ...KNACK_PM2_FORK_DEFAULTS, ...options });
};

export const pm2Restart = async (name) => {
  return pm2Run(async (pm2) => {
    const restartAsync = promisify(pm2.restart).bind(pm2);
    return await restartAsync(name);
  });
};

export const pm2Stop = async (name) => {
  return pm2Run(async (pm2) => {
    const stopAsync = promisify(pm2.stop).bind(pm2);
    return await stopAsync(name);
  });
};

export const pm2Delete = async (name) => {
  return pm2Run(async (pm2) => {
    const deleteAsync = promisify(pm2.delete).bind(pm2);
    return await deleteAsync(name);
  });
};

export const pm2List = async () => {
  return pm2Run(async (pm2) => {
    const listAsync = promisify(pm2.list).bind(pm2);
    return await listAsync();
  });
};

/** Same as `pm2 save`: write the current PM2 process list to the dump file (uses PM2 API, not the shell `pm2` binary). */
export const pm2DumpSave = async (force = false) => {
  return pm2Run(async (pm2) => {
    const dump = promisify(pm2.dump.bind(pm2));
    await dump(force);
  });
};

/** Same as `pm2 resurrect`: restore apps from dump.pm2 under KNACK_PM2_HOME. */
export const pm2Resurrect = async () => {
  return pm2Run(async (pm2) => {
    const resurrect = promisify(pm2.resurrect.bind(pm2));
    await resurrect();
  });
};

/** Ping PM2 god daemon; throws if unreachable. */
export const pm2Ping = async () => {
  return pm2Run(async (pm2) => {
    const pingAsync = promisify(pm2.ping.bind(pm2));
    await pingAsync();
  });
};

/**
 * Pick top-level and nested properties using _.pick internally
 * @param {Object} obj
 * @param {Array<string>} paths
 * @returns {Object}
 */
export const pickNested = (obj, paths) => {
  const result = {};

  for (const path of paths) {
    const value = get(obj, path);
    if (value !== undefined) {
      set(result, path, value);
    }
  }

  return result;
};

export {
  getDockerComposeMode,
  getDockerComposeLibOptions,
  getDockerComposeExec,
} from './docker-compose-resolve.js';
