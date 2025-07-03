import { z } from 'zod';
import { set } from 'lodash-es';
import { stringify , parse } from 'ini'
import { paths } from '../common.js';
import fse from 'fs-extra';
import path from 'path';
const { readFileSync, writeFileSync } = fse;

// Define schemas for responses using zod for validation
const StorageStatusSchema = z.object({
    total: z.number(),
    free: z.number(),
    used: z.number(),
    objects: z.number().optional(),
});

const FileListSchema = z.array(
    z.object({
        Path: z.string(),
        Name: z.string(),
        Size: z.number(),
        MimeType: z.string().optional(),
        ModTime: z.string(),
        IsDir: z.boolean(),
    })
);

const RemoteListSchema = z.object({
    remotes: z.array(z.string()),
});

const JobStatusSchema = z.object({
    id: z.number(),
    success: z.boolean().optional(),
    finished: z.boolean(),
    error: z.string().optional(),
});

class RcloneClient {
    constructor(config) {
        this.baseUrl = config.baseUrl;
        this.auth = btoa(`${config.username}:${config.password}`);
        this.rcloneconfig = path.join(paths.app_util, 'artemis/data/rclone.conf');
    }

    readConfig() {
        const text = readFileSync(this.rcloneconfig, {
            encoding: 'utf-8'
        });
        const config = parse(text);
        return config;
    }

    saveConfig(configObject) {
        const iniText = stringify(configObject);
        writeFileSync(this.rcloneconfig, iniText, { encoding: 'utf-8' });
    }

    async #apiCall(method, params = {}) {
        const response = await fetch(`${this.baseUrl}/${method}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Basic ${this.auth}`,
            },
            body: JSON.stringify(params),
        });

        const data = await response.json();
        if (!response.ok) {
            throw new Error(`Failed to call ${method}: ${JSON.stringify(data)}`);
        }
        return data;
    }

    // Obscure password
    async obscure(clear) {
        if (typeof clear !== 'string' || clear.length === 0) return clear;
        const result = await this.#apiCall('core/obscure', { clear });
        return result.obscured;
    }

    // Get storage status for a remote (e.g., Mega)
    async getStorageStatus(fs) {
        let response = { total: 0, free: 0, used: 0, objects: null };
        try {
            response = await this.#apiCall('operations/about', { fs });
        } catch (error) {
            set(response, 'error', `Failed to get status: ${error.message}`);
            return response;
        }
        // Parse and validate the response
        const parsed = StorageStatusSchema.safeParse(response);
        if (!parsed.success) {
            set(response, 'error', `Failed to get status: ${JSON.stringify(parsed.error)}`);
            return response;
        }

        const data = parsed.data;
        return {
            total: (data.total / 1073741824).toFixed(2), // GB
            free: (data.free / 1073741824).toFixed(2), // GB
            used: (data.used / 1073741824).toFixed(2), // GB
            objects: data.objects,
        };
    }

    // List files in a remote path
    async listFiles(fs, recurse = false, path = '') {
        try {
            const response = await this.#apiCall('operations/list', { fs, remote: path, opt: { recurse, metadata: true } });
            return FileListSchema.parse(response.list);
        } catch (error) {
            return ([]);
        }
    }

    // Copy a file between remotes
    async copyFile({ srcFs, srcRemote, dstFs, dstRemote, _async = true }) {
        const response = await this.#apiCall('operations/copyfile', {
            srcFs,
            srcRemote,
            dstFs,
            dstRemote,
            _async,
        });
        return response.jobid;
    }

    // Move a file between remotes
    async moveFile({ srcFs, srcRemote, dstFs, dstRemote }) {
        const response = await this.#apiCall('operations/movefile', {
            srcFs,
            srcRemote,
            dstFs,
            dstRemote,
            _async: true,
        });
        return response.jobid;
    }

    // Upload a file
    async uploadFile({ fs, remote, local, _async = true }) {
        return await this.#apiCall('operations/uploadfile', { fs, remote, local, opt: { _async } });
    }

    // Delete a file
    async deleteFile(fs, remote) {
        await this.#apiCall('operations/deletefile', { fs, remote });
    }

    // Create a directory
    async createDir(fs, remote) {
        await this.#apiCall('operations/mkdir', { fs, remote });
    }

    // Remove a directory
    async removeDir(fs, remote) {
        await this.#apiCall('operations/rmdir', { fs, remote });
    }

    // List configured remotes
    async listRemotes() {
        const response = await this.#apiCall('config/listremotes');
        return RemoteListSchema.parse(response).remotes;
    }

    // Get core statistics (transfers, errors, etc.)
    async getCoreStats() {
        return await this.#apiCall('core/stats');
    }

    // Check job status
    async checkJobStatus(jobId) {
        const response = await this.#apiCall('job/status', { jobid: jobId });
        return JobStatusSchema.parse(response);
    }

    // Stop a job
    async stopJob(jobId) {
        await this.#apiCall('job/stop', { jobid: jobId });
    }

    // Get rclone version
    async getVersion() {
        const response = await this.#apiCall('core/version');
        return response.version;
    }

    // Sync two remotes (use with caution)
    async sync(srcFs, dstFs) {
        const response = await this.#apiCall('sync/sync', { srcFs, dstFs, _async: true });
        return response.jobid;
    }

    // Get configuration for a specific remote
    async getRemoteConfig(remote) {
        return await this.#apiCall('config/get', { name: remote });
    }

    // Create a new remote (simplified, requires provider-specific parameters)
    async createRemote(name, type, parameters) {
        await this.#apiCall('config/create', { name, type, parameters });
    }

    // Delete a remote
    async deleteRemote(name) {
        await this.#apiCall('config/delete', { name });
    }
}

// Example usage
/*
async function main() {
    const client = new RcloneClient({
        baseUrl: 'http://localhost:5572',
        username: 'admin',
        password: 'your_secure_password',
    });

    try {
        // Check Mega storage status
        const status = await client.getStorageStatus('mega:');
        console.log('Mega Storage:', status);

        // List files in Mega root
        const files = await client.listFiles('mega:', '');
        console.log('Files:', files);

        // List remotes
        const remotes = await client.listRemotes();
        console.log('Remotes:', remotes);

        // Get rclone version
        const version = await client.getVersion();
        console.log('Rclone Version:', version);
    } catch (error) {
        console.error('Error:', error);
    }
}
*/

export default RcloneClient;