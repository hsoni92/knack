import fs from 'fs-extra';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { first, omit, set } from 'lodash-es';
import LowDB from './jsondb.js'; // Ensure this is ESM-compatible
import { paths, readlineInstance } from './common.js'; // Adjust the import path as necessary

fs.ensureDirSync(paths.key_storage); // Ensure the key storage directory exists
fs.ensureDirSync(paths.jsondb); // Ensure the key storage directory exists
class HostManager {
  constructor(dbFile = `${paths.jsondb}/hosts.json`) {
    this.db = new LowDB(dbFile);
  }

  async addHost(hostDetails) {
    const { sshKeyPath } = hostDetails;

    let sshKey = '';
    if (sshKeyPath && fs.existsSync(sshKeyPath)) {
      sshKey = fs.readFileSync(path.resolve(sshKeyPath), 'utf8');
    } else if (sshKeyPath) {
      throw new Error(`SSH key path does not exist: ${sshKeyPath}`);
    }

    set(hostDetails, 'uuid', uuidv4());
    set(hostDetails, 'sshKey', sshKey);
    delete hostDetails.sshKeyPath;
    await this.db.add(hostDetails);

    return hostDetails;
  }

  async getAllHosts() {
    let result = await this.db.getAll();
    result = result.map(item => omit(item, ['sshKey', 'password']));
    return result;
  }

  async getHostByUUID(uuid) {
    return await this.db.getBy({ uuid });
  }

  updateHost(uuid, updates) {
    if (updates.sshKeyPath) {
      if (fs.existsSync(updates.sshKeyPath)) {
        updates.sshKey = fs.readFileSync(path.resolve(updates.sshKeyPath), 'utf8');
      } else {
        throw new Error(`SSH key path does not exist: ${updates.sshKeyPath}`);
      }
      delete updates.sshKeyPath;
    }

    this.db.update({ uuid }, updates);
    return this.getHostByUUID(uuid);
  }

  async deleteHost(uuid) {
    return await this.db.delete({ uuid });
  }

  async findByName(name) {
    return await this.db.findBy('name', name);
  }

  hostExists(uuid) {
    return this.db.exists({ uuid });
  }

  clearAllHosts() {
    this.db.clear();
  }

  countHosts() {
    return this.db.count();
  }
}

const askQuestion = (question) => {
  return new Promise((resolve) => {
    readlineInstance.question(question, (answer) => {
      resolve(answer.trim());
    });
  });
};

export async function getConnectionDetails(name, format = 'json') {
  const manager = new HostManager();
  let result = await manager.findByName(name);
  if (result.length === 0) return '';
  result = first(result);
  const filePath = path.join(
    paths.key_storage,
    `${result?.name}-key`);
  fs.writeFileSync(filePath, result?.sshKey, { mode: 0o600 });
  if (format === 'command-ssh') {
    return `ssh -i ${filePath} ${result.username}@${result.host}`;
  }
  if (format === 'command-portforwarding-pc') {
    if (!result?.pc) throw new Error('PC IP not available for portforward');
    return `ssh -i ${filePath} -L 9440:${result.pc}:9440 ${result.username}@${result.host}`;
  }
  if (format === 'command-portforwarding-pe') {
    if (!result?.pe) throw new Error('PE IP not available for portforward');
    return `ssh -i ${filePath} -L 9440:${result.pe}:9440 ${result.username}@${result.host}`;
  }
  return result;
}

export async function promptSequenceAddHost() {
  const manager = new HostManager();

  try {
    // Get host
    let host = '';
    while (!host) {
      host = (await askQuestion('Host: ')).trim();
      if (!host) {
        console.log('Host cannot be empty. Please try again.');
      }
    }

    // Get username
    let username = '';
    while (!username) {
      username = (await askQuestion('Username (default \'ubuntu\'): ')).trim();
      username = username || 'ubuntu'; // Default to 'ubuntu' if empty
    }

    // Get sshKeyPath
    let sshKeyPath = '';
    while (!sshKeyPath) {
      sshKeyPath = (await askQuestion('sshKeyPath: ')).trim();
      if (!sshKeyPath) {
        console.log('sshKeyPath cannot be empty. Please try again.');
      } else {
        if (!fs.existsSync(sshKeyPath)) {
          console.log(`SSH key path does not exist: ${sshKeyPath}`);
          sshKeyPath = null;
        }
      }
    }

    // Get password (optional)
    const password = (await askQuestion('password: ')).trim();
    // Get pc (optional)
    const pc = (await askQuestion('associated PC: ')).trim();
    // Get pe (optional)
    const pe = (await askQuestion('associated PE: ')).trim();


    // Get name
    let name = '';
    while (!name) {
      name = (await askQuestion('Name (Alias): ')).trim();
      if (!name) {
        console.log('Name cannot be empty. Please try again.');
      }
    }

    const hostObject = {
      host,
      username,
      sshKeyPath,
      password,
      name
    };

    if (pc) set(hostObject, 'pc', pc);
    if (pe) set(hostObject, 'pe', pe);

    // Add host to manager
    await manager.addHost(hostObject);

    console.log('Host added successfully.');
  } catch (error) {
    console.error('Error adding host:', error.message);
  } finally {
    readlineInstance?.close();
  }
}

export { HostManager };
