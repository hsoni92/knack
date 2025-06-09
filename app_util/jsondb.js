import { Low } from 'lowdb';
import { JSONFile } from 'lowdb/node';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

class LowDB {
  constructor(dbFile) {
    // Get the directory of the current module
    const __dirname = fileURLToPath(new URL('.', import.meta.url));
    // Initialize the lowdb adapter and database
    const adapter = new JSONFile(join(__dirname, dbFile));
    this.db = new Low(adapter, { items: [] });
  }

  // Initialize the database (read and set default structure if empty)
  async init() {
    await this.db.read();
    if (!this.db.data) {
      this.db.data = { items: [] };
      await this.db.write();
    }
  }

  // Get all items from the database
  async getAll() {
    await this.db.read();
    return this.db.data.items;
  }

  // Get an item by a condition (e.g., { id: 1 })
  async getBy(condition) {
    await this.db.read();
    return this.db.data.items.find(item =>
      Object.entries(condition).every(([key, value]) => item[key] === value)
    );
  }

  // Add a new item to the database
  async add(item) {
    await this.db.read();
    this.db.data.items.push(item);
    await this.db.write();
  }

  // Update an existing item by a condition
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

  // Delete an item by a condition
  async delete(condition) {
    await this.db.read();
    this.db.data.items = this.db.data.items.filter(item =>
      !Object.entries(condition).every(([key, value]) => item[key] === value)
    );
    await this.db.write();
  }

  // Check if an item exists based on a condition
  async exists(condition) {
    await this.db.read();
    return this.db.data.items.some(item =>
      Object.entries(condition).every(([key, value]) => item[key] === value)
    );
  }

  // Get all items with a specific key/value pair (filtering)
  async findBy(key, value) {
    await this.db.read();
    return this.db.data.items.filter(item => item[key] === value);
  }

  // Clear all data in the database
  async clear() {
    this.db.data.items = [];
    await this.db.write();
  }

  // Count the number of items in the database
  async count() {
    await this.db.read();
    return this.db.data.items.length;
  }

  // Get the first item or undefined if the collection is empty
  async first() {
    await this.db.read();
    return this.db.data.items[0];
  }

  // Get the last item or undefined if the collection is empty
  async last() {
    await this.db.read();
    return this.db.data.items[this.db.data.items.length - 1];
  }

  // Chainable method to query data (returns array for manual chaining)
  async query() {
    await this.db.read();
    return this.db.data.items;
  }

  // Example: Find items with a property `active` set to true
  async findActive() {
    await this.db.read();
    return this.db.data.items.filter(item => item.active === true);
  }

  // Example: Sort items by a specific key (ascending)
  async sortBy(key) {
    await this.db.read();
    return [...this.db.data.items].sort((a, b) => {
      if (a[key] < b[key]) return -1;
      if (a[key] > b[key]) return 1;
      return 0;
    });
  }

  // Example: Get paginated items
  async paginate(page = 1, limit = 10) {
    await this.db.read();
    const start = (page - 1) * limit;
    const end = page * limit;
    return this.db.data.items.slice(start, end);
  }
}

export default LowDB;