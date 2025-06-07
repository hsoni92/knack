// mongosh "mongodb+srv://cluster0.g2jr6cb.mongodb.net/myFirstDatabase" --apiVersion 1 --username hsoni92
// https://www.npmjs.com/package/mongodb
// https://cloud.mongodb.com/

import fs from 'fs';
import { extend, get } from 'lodash-es';
import { MongoClient } from 'mongodb';
import { fileURLToPath } from 'url';
import { config } from './common.js'; // Assuming you have a config.js that exports the config object
import path from 'path';

const IS_DEBUG = false;

// Get __filename and __dirname in ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const options = {
  useNewUrlParser: true,
  useUnifiedTopology: true,
  maxPoolSize: 10,
};

let MongoConnect = class {
  constructor(dbName = 'admin', colName = '', uri = get(config, 'db.mongodb[0]', '')) {
    this.dbName = dbName;
    this.colName = colName;
    this.uri = uri;
    this.client = new MongoClient(this.uri, options);
  }

  cleanup = async () => {
    await this.client.close();
  }

  backup = async (outputDirectory = '/') => {
    try {
      await this.client.connect();
      const adminDb = client.db('admin');
      const databaseList = await adminDb.admin().listDatabases();
      for (const dbInfo of databaseList.databases) {
        if (dbInfo.name !== 'admin' && dbInfo.name !== 'local') {
          const db = this.client.db(dbInfo.name);
          const dumpOptions = {
            out: `${outputDirectory}/${dbInfo.name}`,
            query: {},
            bson: true,
          };
          await db.command({ createBackup: 1, ...dumpOptions });
          console.log(`Backup of database "${dbInfo.name}" completed.`);
        }
      }
    } catch (error) {
      console.error('Backup failed:', error);
    }
  }

  restore = async () => {
    try {
      await this.client.connect();
      const backupDirs = fs.readdirSync(backupDirectory);
      for (const dir of backupDirs) {
        const dbDir = path.join(backupDirectory, dir);
        if (fs.statSync(dbDir).isDirectory()) {
          const dbName = dir;
          const db = this.client.db(dbName);
          const restoreOptions = {
            drop: true, // Drop the existing database before restoring
            bson: true, // Restore from BSON dump
          };
          await db.command({ restore: 1, ...restoreOptions, dir: dbDir });
          console.log(`Database "${dbName}" restored.`);
        }
      }
    } catch (error) {
      console.error('Restore failed:', error);
    }
  }

  backupData = async () => {
    try {
      await this.client.connect();
      const adminDb = this.client.db('admin');
      const databaseList = await adminDb.admin().listDatabases();
      const dataExportJSON = {};
      for (const dbInfo of databaseList.databases) {
        if (dbInfo.name !== 'admin' && dbInfo.name !== 'local') {
          const db = this.client.db(dbInfo.name);
          const collections = await db.listCollections().toArray();
          let collectionsObj = [];
          for (const collection of collections) {
            const thisCollection = db.collection(collection.name);
            const findResult = await thisCollection.find({}).toArray();
            collectionsObj.push({ _collectionName: collection.name, _collectionData: findResult })
          }
          extend(dataExportJSON, { [dbInfo.name]: collectionsObj });
          collectionsObj = [];
        }
      }
      return dataExportJSON;
    } catch (error) {
      console.error('Backup failed:', error);
      return null;
    }
  }

  restoreData = async (backupJSONData = {}, cleanup = false) => {
    try {
      await this.client.connect();
      const adminDb = this.client.db('admin');
      let databaseList = await adminDb.admin().listDatabases();
      databaseList = get(databaseList, 'databases', []);
      databaseList = databaseList.map(item => item.name);
      const restoringDBList = Object.keys(backupJSONData);
      if (cleanup) {
        await this.deleteDatabases(restoringDBList);
        for (const [dbName, dbCollection] of Object.entries(backupJSONData)) {
          const dbObject = this.client.db(dbName);
          dbCollection.forEach(c => {
            const colObject = dbObject.collection(c._collectionName);
            colObject.insertMany(c._collectionData);
          });
        }
      } else {
        for (const [dbName, dbCollection] of Object.entries(backupJSONData)) {
          if (!databaseList.includes(dbName)) {
            const dbObject = this.client.db(dbName);
            dbCollection.forEach(c => {
              const colObject = dbObject.collection(c._collectionName);
              colObject.insertMany(c._collectionData);
            });
          }
        }
      }
      await new Promise(resolve => setTimeout(resolve, 2000));
      console.log(await this.backupData());
    } catch (error) {
      console.error('Restore failed:', error);
    }
  }

  info = () => {
    if (IS_DEBUG) {
      console.log('');
      console.log('MongoDB Atlas');
      console.log(`Fetching from: Database: ${this.dbName}, Collection: ${this.colName}`);
      console.log(`URI: ${this.uri}`);
      console.log('');
    }
  }

  save = async () => {
    const output = await this.get();
    console.log(output);
    fs.writeFileSync(`${this.dbName}.${this.colName}.json`, JSON.stringify(output));
  }

  get = async () => {
    try {
      await this.client.connect();
      this.info();
      const db = this.client.db(this.dbName);
      const collection = db.collection(this.colName);
      const findResult = await collection.find({}).toArray();
      if (IS_DEBUG) {
        console.log(findResult)
      }
      return findResult;
    } catch (e) {
      console.dir(e);
      return [];
    }
  }

  add = async (object) => {
    try {
      await this.client.connect();
      const db = this.client.db(this.dbName);
      const collection = db.collection(this.colName);
      const insertResult = await collection.insertMany([object]);
      if (IS_DEBUG) {
        console.log('Inserted documents =>', insertResult);
      }
    } catch (e) {
      console.dir(e);
    }
  }

  status = async () => {
    try {
      const connection = !!await this.client.connect();
      const dbStatus = this.client.db(this.dbName);
      const collection = !!dbStatus.collection(this.colName);
      return {
        connection,
        database: !!dbStatus,
        collection
      };
    } catch (e) {
      return {
        connection: false,
        database: false,
        collection: false,
        error: e
      };
    }
  }

  delete = async (object) => {
    try {
      await this.client.connect();
      const db = this.client.db(this.dbName);
      const collection = db.collection(this.colName);
      const deleteResult = await collection.deleteMany(object);
      if (IS_DEBUG) {
        console.log('Deleted documents =>', deleteResult);
      }
    } catch (e) {
      console.dir(e);
    }
  }

  update = async (object, objectUpdate) => {
    try {
      await this.client.connect();
      const db = this.client.db(this.dbName);
      const collection = db.collection(this.colName);
      const updateResult = await collection.updateOne(object, objectUpdate);
      if (IS_DEBUG) {
        console.log('Updated documents =>', updateResult);
      }
    } catch (e) {
      console.dir(e);
    }
  }

  deleteDatabases = async (dbNames, silent = true) => {
    for (let i = 0; i < dbNames.length; i++) {
      const dbName = dbNames[i];
      try {
        await this.client.connect();
        const adminDb = this.client.db(dbName);
        const result = await adminDb.command({ dropDatabase: 1, writeConcern: { w: 'majority' } });
        if (result.ok === 1) {
          if (!silent) {
            console.log(`Database '${dbName}' deleted successfully`);
          }
        } else {
          if (!silent) {
            console.error('Database deletion failed:', result);
          }
        }
      } catch (error) {
        console.error('Error deleting database:', error);
      }
    };
  }

}

export default MongoConnect;
