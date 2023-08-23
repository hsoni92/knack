// mongosh "mongodb+srv://cluster0.g2jr6cb.mongodb.net/myFirstDatabase" --apiVersion 1 --username hsoni92
// https://www.npmjs.com/package/mongodb
// https://cloud.mongodb.com/

const fs = require('fs');
const { MongoClient } = require("mongodb");

const IS_DEBUG = false;

const CRED = {
  USER: 'hsoni92',
  PASSWORD: 'jonathandavis',
  HOST: 'cluster0.g2jr6cb.mongodb.net'
};

const uriDefault =
  `mongodb+srv://${CRED.USER}:${CRED.PASSWORD}@${CRED.HOST}`;

let MongoConnect = class {
  constructor(dbName, colName, uri) {
    this.dbName = dbName;
    this.colName = colName;
    this.uri = uri ? uri : uriDefault;
  }

  backup = async (outputDirectory) => {
    const client = new MongoClient(this.uri, { useUnifiedTopology: true });
    try {
      await client.connect();
      const adminDb = client.db('admin');
      const databaseList = await adminDb.admin().listDatabases();
      for (const dbInfo of databaseList.databases) {
        if (dbInfo.name !== 'admin' && dbInfo.name !== 'local') {
          const db = client.db(dbInfo.name);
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
    } finally {
      await client.close();
    }
  }

  restore = async () => {
    const client = new MongoClient(this.uri, { useUnifiedTopology: true });

    try {
      await client.connect();
      const backupDirs = fs.readdirSync(backupDirectory);
      for (const dir of backupDirs) {
        const dbDir = path.join(backupDirectory, dir);
        if (fs.statSync(dbDir).isDirectory()) {
          const dbName = dir;
          const db = client.db(dbName);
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
    } finally {
      await client.close();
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
    const client = new MongoClient(this.uri);
    try {
      await client.connect();
      this.info();
      const db = client.db(this.dbName);
      const collection = db.collection(this.colName);
      const findResult = await collection.find({}).toArray();
      if (IS_DEBUG) {
        console.log(findResult)
      }
      return findResult;
    } catch (e) {
      console.dir(e);
      return [];
    } finally {
      await client.close();
    }
  }

  add = async (object) => {
    const client = new MongoClient(this.uri);
    try {
      await client.connect();
      const db = client.db(this.dbName);
      const collection = db.collection(this.colName);
      const insertResult = await collection.insertMany([object]);
      if (IS_DEBUG) {
        console.log('Inserted documents =>', insertResult);
      }
    } catch (e) {
      console.dir(e);
    } finally {
      await client.close();
    }
  }

  status = async () => {
    const client = new MongoClient(this.uri);
    try {
      const connection = !!await client.connect();
      const dbStatus = client.db(this.dbName);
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
    } finally {
      await client.close();
    }
  }

  delete = async (object) => {
    const client = new MongoClient(this.uri);
    try {
      await client.connect();
      const db = client.db(this.dbName);
      const collection = db.collection(this.colName);
      const deleteResult = await collection.deleteMany(object);
      if (IS_DEBUG) {
        console.log('Deleted documents =>', deleteResult);
      }
    } catch (e) {
      console.dir(e);
    } finally {
      await client.close();
    }
  }

  update = async (object, objectUpdate) => {
    const client = new MongoClient(this.uri);
    try {
      await client.connect();
      const db = client.db(this.dbName);
      const collection = db.collection(this.colName);
      const updateResult = await collection.updateOne(object, objectUpdate);
      if (IS_DEBUG) {
        console.log('Updated documents =>', updateResult);
      }
    } catch (e) {
      console.dir(e);
    } finally {
      await client.close();
    }
  }
}

module.exports = MongoConnect;
