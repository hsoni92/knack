import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import readline from 'readline';
import LowDB from './jsondb.js'; // Ensure this is ESM-compatible

class HostManager {
  constructor(dbFile = 'filesystem/jsondb/hosts.json') {
    this.db = new LowDB(dbFile);
  }

  addHost({ host, username, sshKeyPath, password, name }) {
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

export async function promptSequenceAddHost() {
  try {
    const name = await askQuestion('Enter your name: ');
    if (!name) throw new Error('Name cannot be empty');

    const age = await askQuestion('Enter your age: ');
    if (!/^\d+$/.test(age)) throw new Error('Age must be a number');

    const email = await askQuestion('Enter your email: ');
    if (!/\S+@\S+\.\S+/.test(email)) throw new Error('Invalid email format');

    console.log('\nUser Details:');
    console.log(`Name: ${name}`);
    console.log(`Age: ${age}`);
    console.log(`Email: ${email}`);
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    rl.close();
  }
}

export { HostManager };
