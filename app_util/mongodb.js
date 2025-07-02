// MongoService.js

import fs from 'fs';
import path from 'path';
import { get } from 'lodash-es';
import { MongoClient } from 'mongodb';
import { config } from './common.js';

const IS_DEBUG = false;
const DEFAULT_DB = 'admin';

const MONGO_URI = get(config, 'db.mongodb[0]', '');

const options = {
  useNewUrlParser: true,
  useUnifiedTopology: true,
  maxPoolSize: 10,
};

class MongoService {
  constructor(uri = MONGO_URI, defaultDatabase = DEFAULT_DB, defaultCollection = 'default') {
    if (!uri) {
      throw new Error('MongoDB URI is not defined in config.');
    }
    this.defaultDatabase = defaultDatabase;
    this.client = new MongoClient(uri, options);
    this.clientPromise = this.client.connect(); // Establishes pool once, reused across methods
    this.defaultCollection = defaultCollection;
  }

  async getCollection() {
    const client = await this.clientPromise;
    const db = client.db(this.defaultDatabase);
    return db.collection(this.defaultCollection);
  }

  async getAll() {
    const collection = await this.getCollection(this.defaultDatabase, this.defaultCollection);
    const results = await collection.find({}).toArray();
    if (IS_DEBUG) console.log(results);
    return results;
  }

  async insert(data) {
    const collection = await this.getCollection(this.defaultDatabase, this.defaultCollection);
    const result = await collection.insertMany([data]);
    if (IS_DEBUG) console.log('Inserted:', result.insertedCount);
    return result;
  }

  async delete(query) {
    const collection = await this.getCollection(this.defaultDatabase, this.defaultCollection);
    const result = await collection.deleteMany(query);
    if (IS_DEBUG) console.log('Deleted:', result.deletedCount);
    return result;
  }

  async update(filter, update) {
    const collection = await this.getCollection(this.defaultDatabase, this.defaultCollection);
    const result = await collection.updateOne(filter, update);
    if (IS_DEBUG) console.log('Updated:', result.modifiedCount);
    return result;
  }

  async status() {
    try {
      await this.clientPromise;
      const collection = await this.getCollection(this.defaultDatabase, this.defaultCollection);
      return {
        connection: true,
        database: !!collection.db,
        collection: !!collection,
      };
    } catch (e) {
      return {
        connection: false,
        database: false,
        collection: false,
        error: e,
      };
    }
  }

  async backupData(outputDir = '.') {
    const client = await this.clientPromise;
    const adminDb = client.db(DEFAULT_DB);
    const databaseList = await adminDb.admin().listDatabases();
    const exportData = {};

    for (const { name: dbName } of databaseList.databases) {
      if (['admin', 'local'].includes(dbName)) continue;
      const db = client.db(dbName);
      const collections = await db.listCollections().toArray();
      exportData[dbName] = [];

      for (const { name: colName } of collections) {
        const col = db.collection(colName);
        const docs = await col.find({}).toArray();
        exportData[dbName].push({ _collectionName: colName, _collectionData: docs });
      }
    }

    const filePath = path.join(outputDir, 'mongo_backup.json');
    fs.writeFileSync(filePath, JSON.stringify(exportData, null, 2));
    console.log(`Backup written to ${filePath}`);
    return exportData;
  }

  async restoreData(data, cleanup = false) {
    const client = await this.clientPromise;
    const dbNames = Object.keys(data);

    if (cleanup) {
      for (const dbName of dbNames) {
        const db = client.db(dbName);
        await db.dropDatabase();
      }
    }

    for (const [dbName, collections] of Object.entries(data)) {
      const db = client.db(dbName);
      for (const { _collectionName, _collectionData } of collections) {
        const col = db.collection(_collectionName);
        if (_collectionData.length > 0) {
          await col.insertMany(_collectionData);
        }
      }
    }

    console.log('Restore complete.');
  }

  async deleteDatabases(dbNames, silent = true) {
    const client = await this.clientPromise;

    for (const dbName of dbNames) {
      try {
        const db = client.db(dbName);
        const result = await db.dropDatabase();
        if (!silent && result.ok) {
          console.log(`Dropped database: ${dbName}`);
        }
      } catch (e) {
        if (!silent) console.error(`Failed to drop ${dbName}:`, e);
      }
    }
  }

  info() {
    if (IS_DEBUG) {
      console.log('MongoDB Info');
      console.log(`DB: ${this.defaultDatabase}, Collection: ${this.defaultCollection}`);
      console.log(`URI: ${MONGO_URI}`);
    }
  }
}

export default MongoService;
