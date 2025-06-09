import fs from 'fs-extra';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { first } from 'lodash-es';
import readline from 'readline';
import LowDB from './jsondb.js'; // Ensure this is ESM-compatible
import { paths } from './common.js'; // Adjust the import path as necessary

fs.ensureDirSync(paths.key_storage); // Ensure the key storage directory exists
class HostManager {
  constructor(dbFile = 'filesystem/jsondb/hosts.json') {
    this.db = new LowDB(dbFile);
  }

  addHost(hostDetails) {
    const { host, username, sshKeyPath, password, name } = hostDetails;
    console.log(hostDetails);
    let sshKey = '';
    if (sshKeyPath && fs.existsSync(sshKeyPath)) {
      sshKey = fs.readFileSync(path.resolve(sshKeyPath), 'utf8');
    } else if (sshKeyPath) {
      throw new Error(`SSH key path does not exist: ${sshKeyPath}`);
    }

    const entry = {
      uuid: uuidv4(),
      host,
      username,
      sshKey,
      password,
      name
    };
    this.db.add(entry);
    return entry;
  }

  getAllHosts() {
    return this.db.getAll();
  }

  getHostByUUID(uuid) {
    return this.db.getBy({ uuid });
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

  deleteHost(uuid) {
    this.db.delete({ uuid });
  }

  findByName(name) {
    return this.db.findBy('name', name);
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

// Readline setup
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const askQuestion = (question) => {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      resolve(answer.trim());
    });
  });
};

export async function getConnectionDetails(name) {
  const manager = new HostManager();
  let result = await manager.findByName(name);
  if (result.length === 0) return '';
  result = first(result);
  const filePath = path.join(
    paths.key_storage,
    `${result?.name}-key`);
  fs.writeFileSync(filePath, result?.sshKey);
  result.sshKeyPath = filePath;
  return result;
}

export async function promptSequenceAddHost() {
  const manager = new HostManager();
  let rl;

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

    // Get name
    let name = '';
    while (!name) {
      name = (await askQuestion('Name (Alias): ')).trim();
      if (!name) {
        console.log('Name cannot be empty. Please try again.');
      }
    }

    // Add host to manager
    manager.addHost({
      host,
      username,
      sshKeyPath,
      password,
      name
    });

    console.log('Host added successfully.');
  } catch (error) {
    console.error('Error adding host:', error.message);
  } finally {
    rl?.close();
  }
}

export { HostManager };
