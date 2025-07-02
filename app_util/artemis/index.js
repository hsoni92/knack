import { set } from 'lodash-es';
import RcloneClient from './RClone.js';

class Artemis {
    constructor(config) {
        this.config = config;
        this.rclone = new RcloneClient(config);
    }

    async status() {
        const response = { 'remotes': [], 'storage': {} };
        const remotes = await this.rclone.listRemotes('Box:');
        response['remotes'] = remotes;
        for (let i = 0; i < remotes.length; i++) {
            response['storage'][remotes[i]] = await this.rclone.getStorageStatus(`${remotes[i]}:`);
        }
        const allStorages = Object.values(response['storage']);
        set(response, 'total', allStorages.reduce((acc, curr) => acc + parseFloat(curr.total), 0));
        set(response, 'free', allStorages.reduce((acc, curr) => acc + parseFloat(curr.free), 0));
        set(response, 'used', allStorages.reduce((acc, curr) => acc + parseFloat(curr.used), 0));
        return response;
    }
};

const client = new Artemis({ baseUrl: 'http://localhost:5572', username: 'admin', password: 'your_secure_password' });
export default client;
