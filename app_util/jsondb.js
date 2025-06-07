import { LowSync } from 'lowdb';
import { JSONFile, JSONFileSync } from 'lowdb/node'

class LowDB {
  constructor(dbFile) {
    // Initialize the lowdb adapter and database
    const adapter = new JSONFileSync(dbFile);
    this.db = LowSync(adapter);

    // Set default structure if the DB is empty
    this.db.defaults({ items: [] }).write();
  }

  // Get all items from the database
  getAll() {
    return this.db.get('items').value();
  }

  // Get an item by a condition (e.g. { id: 1 })
  getBy(condition) {
    return this.db.get('items').find(condition).value();
  }

  // Add a new item to the database
  add(item) {
    this.db.get('items')
      .push(item)
      .write();
  }

  // Update an existing item by a condition
  update(condition, updates) {
    this.db.get('items')
      .find(condition)
      .assign(updates)
      .write();
  }

  // Delete an item by a condition
  delete(condition) {
    this.db.get('items')
      .remove(condition)
      .write();
  }

  // Check if an item exists based on a condition
  exists(condition) {
    return this.db.get('items').find(condition).value() !== undefined;
  }

  // Get all items with a specific key/value pair (filtering)
  findBy(key, value) {
    return this.db.get('items')
      .filter(item => item[key] === value)
      .value();
  }

  // Clear all data in the database
  clear() {
    this.db.set('items', []).write();
  }

  // Count the number of items in the database
  count() {
    return this.db.get('items').size().value();
  }

  // Get the first item or null if the collection is empty
  first() {
    return this.db.get('items').first().value();
  }

  // Get the last item or null if the collection is empty
  last() {
    return this.db.get('items').last().value();
  }

  // Chainable method to query data
  query() {
    return this.db.get('items');
  }

  // Example: Find items with a property `active` set to true
  findActive() {
    return this.db.get('items').filter(item => item.active === true).value();
  }

  // Example: Sort items by a specific key (ascending)
  sortBy(key) {
    return this.db.get('items').sortBy(key).value();
  }

  // Example: Get paginated items
  paginate(page = 1, limit = 10) {
    return this.db.get('items')
      .slice((page - 1) * limit, page * limit)
      .value();
  }
}

export default LowDB;
