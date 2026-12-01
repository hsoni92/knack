import { Low } from 'lowdb';
import { JSONFile } from 'lowdb/node';
import fs from 'fs-extra';
import { get, set } from 'lodash-es';

class LowDB {
  constructor(dbFile) {
    // Ensure the file exists
    fs.ensureFileSync(dbFile);

    // Initialize with empty structure if file is empty or invalid
    let data = { items: [], timestamps: {} };
    try {
      const fileData = fs.readJsonSync(dbFile, { throws: false }) || {};
      set(data, 'items', get(fileData, 'items', []));
      set(data, 'timestamps', get(fileData, 'timestamps', {}));
    } catch (err) { }
    fs.writeJsonSync(dbFile, data, { spaces: 2 });

    // Set up LowDB
    const adapter = new JSONFile(dbFile);
    this.db = new Low(adapter, { items: [] });
  }

  async cache(dataGeneratorFn, timeout) {
    await this.db.read();

    const now = Math.floor(Date.now() / 1000); // current time in seconds
    const ts = this.db.data.timestamps?.cache || 0;

    if (now < ts && this.db.data.items.length > 0) {
      return this.db.data.items; // return cached data
    }

    // Generate new data and cache it
    const data = await dataGeneratorFn();
    this.db.data.items = Array.isArray(data) ? data : [data];
    this.db.data.timestamps = { ...(this.db.data.timestamps || {}), cache: now + timeout };
    await this.db.write();

    return this.db.data.items;
  }

  async getAll() {
    await this.db.read();
    return this.db.data.items;
  }

  async getBy(condition) {
    await this.db.read();
    return this.db.data.items.find(item =>
      Object.entries(condition).every(([key, value]) => item[key] === value)
    );
  }

  async add(item) {
    await this.db.read();
    this.db.data.items.push(item);
    await this.db.write();
  }

  async update(condition, updates) {
    await this.db.read();
    const item = this.db.data.items.find(item =>
      Object.entries(condition).every(([key, value]) => item[key] === value)
    );
    if (item) {
      Object.assign(item, updates);
      await this.db.write();
    }
  }

  async delete(condition) {
    await this.db.read();
    this.db.data.items = this.db.data.items.filter(item =>
      !Object.entries(condition).every(([key, value]) => item[key] === value)
    );
    await this.db.write();
  }

  async exists(condition) {
    await this.db.read();
    return this.db.data.items.some(item =>
      Object.entries(condition).every(([key, value]) => item[key] === value)
    );
  }

  async findBy(key, value) {
    await this.db.read();
    return this.db.data.items.filter(item => item[key] === value);
  }

  async clear() {
    this.db.data.items = [];
    await this.db.write();
  }

  async count() {
    await this.db.read();
    return this.db.data.items.length;
  }

  async first() {
    await this.db.read();
    return this.db.data.items[0];
  }

  async last() {
    await this.db.read();
    return this.db.data.items[this.db.data.items.length - 1];
  }

  async query() {
    await this.db.read();
    return this.db.data.items;
  }

  async findActive() {
    await this.db.read();
    return this.db.data.items.filter(item => item.active === true);
  }

  async sortBy(key) {
    await this.db.read();
    return [...this.db.data.items].sort((a, b) => {
      if (a[key] < b[key]) return -1;
      if (a[key] > b[key]) return 1;
      return 0;
    });
  }

  async paginate(page = 1, limit = 10) {
    await this.db.read();
    const start = (page - 1) * limit;
    const end = page * limit;
    return this.db.data.items.slice(start, end);
  }
}

export default LowDB;
