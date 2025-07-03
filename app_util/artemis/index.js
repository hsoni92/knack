import { get, set, flatten, orderBy, first, map, pick } from 'lodash-es';
import prettyjson from 'prettyjson';
import { execa } from 'execa';
import fs from 'fs-extra';
import ora from 'ora';
import path from 'path';
import Fuse from 'fuse.js';
import RcloneClient from './RClone.js';
import ArtemisDatabase from './database.js';
import { classifyByMimeType, hash, paths, safeUnlinkSync, safeMoveSync } from '../common.js';
import JSONDB from '../jsondb.js';

class Artemis {
    constructor(config) {
        this.config = config;
        this.rclone = new RcloneClient(config);
        this.adb = new ArtemisDatabase();
        this.cachePath = paths.cache;
        this.downloadsPath = path.join(paths.artemis, 'data', 'downloads');
        this.uploadsPath = path.join(paths.artemis, 'data', 'uploads');
        this.filemapjson = new JSONDB(path.join(this.cachePath, 'filemap.json'));
        this.statusjson = new JSONDB(path.join(this.cachePath, 'status.json'));
        fs.ensureDirSync(this.downloadsPath);
        fs.ensureDirSync(this.uploadsPath);
    }

    async exec(commandArgs) {
        const cmdline = `docker exec rclone rclone ${commandArgs.join(' ')}`;
        const spinner = ora(cmdline).start();
        try {
            const { stdout } = await execa('docker', ['exec', 'rclone', 'rclone', ...commandArgs]);
            spinner.succeed(cmdline);
            console.log(stdout);
        } catch (error) {
            spinner.fail('Rclone command failed.');
            console.error(error.stderr || error);
        }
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

    async status(cache = false) {
        // TODO auto cache based on last update time
        if (cache) {
            const cachedStatus = first(await this.statusjson.getAll()) || [];
            return cachedStatus;
        }
        await this.statusjson.clear();
        const spinner = ora('Fetching artemis status...').start();
        let version = 'unknown';
        try {
            version = await this.rclone.getVersion();
        } catch (error) {
            spinner.stop();
            return { services: { rclone: 'Not running or not configured.' } };
        }

        const storageNodes = await this.adb.listStorageNodes();
        const response = { 'remotes': [], 'storage': {} };

        let remotes = await this.rclone.listRemotes();
        remotes = remotes.filter(remote => remote !== 'local');
        response['remotes'] = remotes;

        // Perform storage status fetches in parallel
        const storageStatusPromises = remotes.map(remote => this.rclone.getStorageStatus(`${remote}:`));
        const storageStatuses = await Promise.all(storageStatusPromises);

        for (let i = 0; i < remotes.length; i++) {
            const remote = remotes[i];
            const status = storageStatuses[i];
            const correspondingNode = storageNodes.find(node => node.node === remote) || {};
            status['type'] = correspondingNode?.type || 'unknown';
            status['email'] = correspondingNode?.email || 'unknown';
            response['storage'][remote] = status;
        }

        const allStorages = Object.values(response['storage']);
        set(response, 'total', allStorages.reduce((acc, curr) => acc + parseFloat(curr.total), 0));
        set(response, 'free', allStorages.reduce((acc, curr) => acc + parseFloat(curr.free), 0));
        set(response, 'used', allStorages.reduce((acc, curr) => acc + parseFloat(curr.used), 0));
        set(response, 'version', version);
        spinner.stop();
        await this.statusjson.add(response);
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
        const filemap = {};
        let spinner = ora('Finding all artemis nodes').start();
        const storageNodes = await this.adb.listStorageNodes();
        spinner.stop();

        spinner = ora(`Listing files from ${storageNodes.length} artemis nodes...`).start();

        // Map nodes to promises of their file lists
        const promises = storageNodes.map(async ({ node, email, type }) => {
            let files = await this.rclone.listFiles(`${node}:`, true);
            files = files.map(file => {
                set(file, 'Id', hash(`${node}:${file.Path}`));
                set(file, 'Node', node);
                set(file, 'NodeAddress', `${type}::${email}`);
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
        await this.filemapjson.clear();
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
        const containerDownloadPath = path.join('downloads', targetFile.Name);
        try {
            await this.rclone.copyFile({
                srcFs: `${targetFile.Node}:`,
                srcRemote: targetFile.Path,
                dstFs: 'local:',
                dstRemote: containerDownloadPath,
                _async: false,
            });
        } catch (error) {
            spinner.fail(`Failed to download ${targetFile.Name}`);
            return { status: 'error', message: error.message };
        }
        const absoluteDownloadPath = path.join(this.downloadsPath, targetFile.Name);
        const targetPath = path.join(process.cwd(), targetFile.Name);
        safeMoveSync(absoluteDownloadPath, targetPath);
        spinner.succeed('Download successful');
        return ({ status: 'success', location: targetPath, file: targetFile.Name });
    }

    async upload(filepath = null, _orderBy = 'free') {
        // If only filename is given, resolve to get from pwd
        if (filepath === path.basename(filepath)) {
            filepath = path.join(process.cwd(), filepath);
        }
        if (!fs.existsSync(filepath)) return { status: 'error', message: `File does not exist: ${filepath}` };
        const stat = await fs.stat(filepath);
        if (!stat.isFile())return { status: 'error', message: `Path is not a file: ${filepath}` };
        const fileMetadata = { file: pick(stat, 'size', 'mtime', 'ctime') };
        set(fileMetadata, 'name', path.basename(filepath));
        set(fileMetadata, 'file.sizeGB', Math.round((stat.size / (1024 ** 3)) * 1e9) / 1e9);
        console.log(prettyjson.render(fileMetadata));

        // Bring the file to container uploads directory
        const containerFilePath = path.join(this.uploadsPath, path.basename(filepath));
        fs.copyFileSync(filepath, containerFilePath);

        const status = await this.status(true);
        const remotes = status.remotes || [];
        let storage = status.storage || [];
        const errorReason = [];
        storage = map(storage, (v, k) => ({ node: k, ...v }));
        // Remove error nodes
        let filteredStorage = storage.filter(item => !item?.error);
        // Remove nodes with less than 100 MB(0.1 GB) space free space
        filteredStorage = filteredStorage.filter(item => parseFloat(get(item, 'free', 0)) > 0.1);
        if (filteredStorage.length === 0) errorReason.push('No nodes have free space available');
        // Remove if uploading file size is more than any free space
        filteredStorage = filteredStorage.filter(item => (parseFloat(get(item, 'free', 0)) > fileMetadata.file.sizeGB));
        if (filteredStorage.length === 0) errorReason.push(`File size ${fileMetadata.file.sizeGB} too large for any available nodes`);
        const sortedStorage = orderBy(filteredStorage, (item) => parseFloat(get(item, _orderBy)), ['desc']);
        if (sortedStorage.length === 0) {
            return ({
                status: 'error',
                message: 'No valid storage nodes found.',
                reason,
                nodes: {
                    available: sortedStorage.length,
                    unavailable: remotes.length - sortedStorage.length,
                    total: remotes.length,
                }
            });
        }
        const selectedRemote = first(sortedStorage);
        const combinedName = `${selectedRemote.type}::${selectedRemote.email}`;
        let spinner = ora(`Auto identifying remote to upload`).start();
        spinner.succeed(`Selected 1/${remotes.length} remote, ordered by ${_orderBy}`);
        spinner.succeed(`Selected: (${selectedRemote.node}) ${combinedName}, ${selectedRemote.free / selectedRemote.total * 100}%`);
        const uploadingSpinner = ora(`uploading...`).start();
        // Copy to remote
        try {
            await this.rclone.copyFile({
                srcFs: `local:`,
                srcRemote: 'uploads/' + path.basename(filepath),
                dstFs: `${selectedRemote.node}:`,
                dstRemote: '/' + path.basename(filepath),
                _async: false,
                _config: { verbose: true }
            });
        } catch (error) {
            spinner.fail(`Failed to upload ${path.basename(filepath)}`);
            uploadingSpinner.stop();
            return { status: 'error', message: error.message };
        } finally {
            safeUnlinkSync(containerFilePath);
        }
        uploadingSpinner.succeed('Uploaded successfully');
        return { status: 'success', message: `uploaded to ${combinedName}` };
    }
};

const client = new Artemis({ baseUrl: 'http://localhost:5572', username: 'admin', password: 'your_secure_password' });
export default client;
