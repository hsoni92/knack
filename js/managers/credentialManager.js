import fs from 'fs-extra';
import { v4 as uuidv4 } from 'uuid';
import { omit } from 'lodash-es';
import LowDB from '../database/jsondb.js';
import { paths, jsonDatabases } from '../common.js';
import { decryptItems, decryptItem, encryptItem } from '../utils/dataManager.js';

fs.ensureDirSync(paths.jsondb);

const SENSITIVE_KEYS = ['token', 'password', 'secret'];
const NESTED_SENSITIVE_KEYS = ['token', 'password', 'secret', 'apiKey', 'provisioningKey'];

class CredentialManager {
  constructor(dbFile = `${paths.jsondb}/${jsonDatabases.CREDENTIALS}`) {
    this.db = new LowDB(dbFile);
  }

  async add(payload = {}) {
    const item = {
      id: uuidv4(),
      service: payload.service?.trim(),
      name: payload.name?.trim(),
      username: payload.username?.trim() || '',
      token: payload.token || '',
      password: payload.password || '',
      secret: payload.secret || '',
      ...(Array.isArray(payload.keys) ? { keys: payload.keys } : {}),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const encrypted = encryptItem(item, jsonDatabases.CREDENTIALS);
    await this.db.add(encrypted);
    return this.getById(item.id);
  }

  async getAll() {
    let items = await this.db.getAll();
    items = decryptItems(items, jsonDatabases.CREDENTIALS);
    return items.map((item) => {
      const safe = omit(item, SENSITIVE_KEYS);
      if (Array.isArray(safe.keys)) {
        safe.keys = safe.keys.map((entry) => omit(entry, NESTED_SENSITIVE_KEYS));
      }
      return safe;
    });
  }

  async getById(id) {
    const item = await this.db.getBy({ id });
    return item ? decryptItem(item, jsonDatabases.CREDENTIALS) : item;
  }

  async findByName(name) {
    const items = await this.db.findBy('name', name);
    return decryptItems(items, jsonDatabases.CREDENTIALS);
  }

  async getByName(name) {
    const items = await this.findByName(name);
    return items[0] ?? null;
  }

  async findByService(service) {
    const items = await this.db.findBy('service', service);
    return decryptItems(items, jsonDatabases.CREDENTIALS);
  }

  async update(id, updates = {}) {
    const updatePayload = {
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    const encrypted = encryptItem(updatePayload, jsonDatabases.CREDENTIALS);
    await this.db.update({ id }, encrypted);
    return this.getById(id);
  }

  async delete(id) {
    return this.db.delete({ id });
  }
}

const credential = new CredentialManager();

export { CredentialManager, credential };
