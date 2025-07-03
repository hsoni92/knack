import { set, flatten } from 'lodash-es';
import { execa } from 'execa';
import ora from 'ora';
import path from 'path';
import Fuse from 'fuse.js';
import RcloneClient from './RClone.js';
import ArtemisDatabase from './database.js';
import { classifyByMimeType, hash, paths } from '../common.js';
import JSONDB from '../jsondb.js';

class Artemis {
    constructor(config) {
        this.config = config;
        this.rclone = new RcloneClient(config);
        this.adb = new ArtemisDatabase();
        this.cachePath = paths.cache;
        this.filemapjson = new JSONDB(path.join(this.cachePath, 'filemap.json'));
    }

    async start() {
        try {
            const spinner = ora('Starting artemis...').start();
            const { stdout } = await execa('docker-compose', ['up', '-d'], { cwd: paths.artemis });
            spinner.succeed('Started artemis services');
        } catch (error) {
            console.error('Failed to run docker-compose:', error);
        }
    }

    async status() {
        const version = null;
        try {
            version = await this.rclone.getVersion();
        } catch (error) { return { services: { rclone: 'Not running or not configured.' } }; }
        const storageNodes = await this.adb.listStorageNodes();
        const response = { 'remotes': [], 'storage': {} };
        let remotes = await this.rclone.listRemotes();
        remotes = remotes.filter(remote => remote !== 'local');
        response['remotes'] = remotes;
        for (let i = 0; i < remotes.length; i++) {
            response['storage'][remotes[i]] = await this.rclone.getStorageStatus(`${remotes[i]}:`);
            const correspondingNode = storageNodes.find(node => node.node === remotes[i]) || {};
            response['storage'][remotes[i]]['type'] = correspondingNode?.type || 'unknown';
            response['storage'][remotes[i]]['email'] = correspondingNode?.email || 'unknown';
        }
        const allStorages = Object.values(response['storage']);
        set(response, 'total', allStorages.reduce((acc, curr) => acc + parseFloat(curr.total), 0));
        set(response, 'free', allStorages.reduce((acc, curr) => acc + parseFloat(curr.free), 0));
        set(response, 'used', allStorages.reduce((acc, curr) => acc + parseFloat(curr.used), 0));
        return response;
    }

    async relationships() {
        const artemisNodes = await this.adb.relationships();
        return artemisNodes;
    }

    async reconfig() {
        const initObject = {};
        const storageNodes = await this.adb.listStorageNodes();
        for (let i = 0; i < storageNodes.length; i++) {
            const { node, type, login_password, client_id, client_secret, email, accessToken } = storageNodes[i];
            const obscuredPassword = await this.rclone.obscure(login_password);
            if (type === 'mega') {
                initObject[node] = {
                    type,
                    pass: obscuredPassword,
                    user: email,
                };
            } else if (type === 'koofr') {
                initObject[node] = {
                    type,
                    password: obscuredPassword,
                    endpoint: 'https://app.koofr.net',
                    user: email,
                };
            } else {
                initObject[node] = {
                    type,
                    password: obscuredPassword,
                    client_id,
                    client_secret,
                    username: email,
                    token: JSON.stringify({ access_token: accessToken, token_type: "bearer", expiry: "0001-01-01T00:00:00Z" })
                };
            }
            // Needed to support local filesystem
            initObject['local'] = { type: 'local' };
        }
        return this.rclone.saveConfig(initObject);
    }

    async listFiles() {
        await this.filemapjson.clear();
        const filemap = {};
        let spinner = ora('Finding all artemis nodes').start();
        const storageNodes = await this.adb.listStorageNodes();
        spinner.stop();

        spinner = ora(`Listing files from ${storageNodes.length} artemis nodes...`).start();

        // Map nodes to promises of their file lists
        const promises = storageNodes.map(async ({ node }) => {
            let files = await this.rclone.listFiles(`${node}:`, true);
            files = files.map(file => {
                set(file, 'Id', hash(`${node}:${file.Path}`));
                set(file, 'Node', node);
                set(file, 'Tags', classifyByMimeType(file.MimeType));
                return file;
            });
            return { node, files };
        });

        // Await all the promises concurrently
        const results = await Promise.all(promises);

        // Build filemap from results
        results.forEach(({ node, files }) => {
            filemap[node] = files;
        });

        await this.filemapjson.add(filemap);
        spinner.stop();
        return filemap;
    }

    listFilesFlatMap = async () => {
        const filemap = await this.filemapjson.getAll() || [];
        const allfiles = flatten(Object.values(filemap[0]));
        return allfiles;
    }

    async search(query) {
        const allfiles = await this.listFilesFlatMap() || [];
        const fuse = new Fuse(allfiles, {
            keys: ['Name', 'Tags', 'MimeType'], // fields to index
            threshold: 0.3          // fuzzy tolerance
        });
        const results = fuse.search(query);
        return results;
    }

    async download(fileId) {
        const allfiles = await this.listFilesFlatMap();
        const targetFile = allfiles.find(file => file.Id === fileId) || null;
        const spinner = ora(`Downloading file ${targetFile.Name} with id ${fileId}`).start();
        if (!targetFile) {
            spinner.stop();
            throw new Error(`File with ID ${fileId} not found.`);
        }
        const downloadPath = path.join('downloads', targetFile.Name);
        try {
            await this.rclone.copyFile({
                srcFs: `${targetFile.Node}:`,
                srcRemote: targetFile.Path,
                dstFs: 'local:',
                dstRemote: downloadPath,
                _async: false,
            });
        } catch (error) {
            spinner.fail(`Failed to download ${targetFile.Name}`);
            return { status: 'error', message: error.message };
        }
        spinner.succeed(`Downloaded at: ${downloadPath}`);
        return ({ status: 'success' });
    }
};

const client = new Artemis({ baseUrl: 'http://localhost:5572', username: 'admin', password: 'your_secure_password' });
export default client;
