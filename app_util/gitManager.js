import fs from 'fs-extra';
import { v4 as uuidv4 } from 'uuid';
import { first, omit } from 'lodash-es';
import LowDB from './jsondb.js'; // Ensure this is ESM-compatible
import { paths, readlineInstance } from './common.js'; // Adjust path as needed

fs.ensureDirSync(paths.key_storage); // Just in case we use it for something else

class GitManager {
  constructor(dbFile = 'filesystem/jsondb/git_credentials.json') {
    this.db = new LowDB(dbFile);
  }

  async addCredential({ name, username, token }) {
    const entry = {
      id: uuidv4(),
      name,
      username,
      token
    };
    await this.db.add(entry);
    return entry;
  }

  async getAllCredentials() {
    let result = await this.db.getAll();
    result = result.map(item => omit(item, ['token']));
    return result;
  }

  async getCredentialById(id) {
    return await this.db.getBy({ id });
  }

  updateCredential(id, updates) {
    this.db.update({ id }, updates);
    return this.getCredentialById(id);
  }

  async deleteCredential(id) {
    return await this.db.delete({ id });
  }

  async findByName(name) {
    return await this.db.findBy('name', name);
  }

  credentialExists(id) {
    return this.db.exists({ id });
  }

  clearAllCredentials() {
    this.db.clear();
  }

  countCredentials() {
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

// Return credential details for a given name
export async function getCredentialDetails(name, repoAddress, format = 'json') {
  const manager = new GitManager();
  let result = await manager.findByName(name);
  if (result.length === 0) return '';
  result = first(result);

  if (format === 'command') {
    if (result?.repository?.includes('bitbucket'))return `git clone ${result?.repository}`;
    const truncatedRepoAddress = repoAddress.replace(/.*github\.com[/:]/, 'github.com/');
    return `git clone https://${result.username}:${result.token}@${truncatedRepoAddress}`
  }

  return result;
}

// CLI sequence to add a new credential
export async function promptSequenceAddCredential() {
  const manager = new GitManager();

  try {
    let name = '';
    while (!name) {
      name = (await askQuestion('Name (Alias): ')).trim();
      if (!name) {
        console.log('Name cannot be empty. Please try again.');
      }
    }

    let username = '';
    while (!username) {
      username = (await askQuestion('Git Username: ')).trim();
      if (!username) {
        console.log('Username cannot be empty. Please try again.');
      }
    }

    let token = '';
    while (!token) {
      token = (await askQuestion('Personal Access Token: ')).trim();
      if (!token) {
        console.log('Token cannot be empty. Please try again.');
      }
    }

    await manager.addCredential({ name, username, token });
    console.log('Credential added successfully.');
  } catch (error) {
    console.error('Error adding credential:', error.message);
  } finally {
    readlineInstance.close();
  }
}

export { GitManager };

// git clone https://x-token-auth:ATCTT3xFfGN0efh4plC-SPitwvzJmWu-xc994zTQfZ177oX6lcpmS7N7xF1jVvk6ywvhm24c461mSYAxipEoIjzCDjmi64QjJcx6wbW5_1aA_KWb_vjEXR1moRRZxCMzR_mmaA5pUgsZZHOdn2G-O_zh7CUmgth7fWojuUq0Bojts8RnpksattM=48393995@bitbucket.org/testhive/testhive-pinnacle.git
