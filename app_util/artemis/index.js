import RcloneClient from './RClone.js';

class Artemis {
    constructor(config) {
        this.config = config;
        this.rclone = new RcloneClient(config);
    }

    async status() {
        const response = {};
        const remotes = await this.rclone.listRemotes('Box:');
        response['remotes'] = remotes;
        for (let i = 0; i < remotes.length; i++) {
            try {
                response[remotes[i]] = await this.rclone.getStorageStatus(`${remotes[i]}:`);
            } catch (error) {
                response[remotes[i]] = { error: `Failed to get status for ${remotes[i]}: ${error.message}` };
            }
        }
        return response;
    }
};

const client = new Artemis({ baseUrl: 'http://localhost:5572', username: 'admin', password: 'your_secure_password' });
export default client;
