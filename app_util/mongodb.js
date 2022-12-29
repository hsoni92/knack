const { MongoClient } = require("mongodb");

const uriDefault =
  "mongodb+srv://hsoni92:jonathandavis@cluster0.g2jr6cb.mongodb.net";

class MongoConnect {
  constructor(dbName, colName, uri) {
    this.dbName = dbName;
    this.colName = colName;
    this.uri = uri ? uri : uriDefault;
  }

  info = () => {
    console.log('');
    console.log(`-- MongoDB Atlas --`);
    console.log(`Fetching from: Database: ${this.dbName}, Collection: ${this.colName}`);
    console.log(`URI: ${this.uri}`);
    console.log('');
  }

  get = async () => {
    const client = new MongoClient(this.uri);
    try {
      await client.connect();
      this.info();
      const db = client.db(this.dbName);
      const collection = db.collection(this.colName);
      const findResult = await collection.find({}).toArray();
      console.log('Result:\n');
      console.log(findResult);
    } catch (e) {
      console.dir(e);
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
      console.log('Inserted documents =>', insertResult);
    } catch (e) {
      console.dir(e);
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
      console.log('Deleted documents =>', deleteResult);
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
      console.log('Updated documents =>', updateResult);
    } catch (e) {
      console.dir(e);
    } finally {
      await client.close();
    }
  }
}

const obj = new MongoConnect('ntnx', 'ip_table');
obj.get();
// obj.add({ address: 'hellow' });
// obj.delete({ address: 'hellow' });
// obj.delete({ address: 'hellow' }, { ip_address: '10.6.7.8' });
// obj.get();


// mongosh "mongodb+srv://cluster0.g2jr6cb.mongodb.net/myFirstDatabase" --apiVersion 1 --username hsoni92

// https://www.npmjs.com/package/mongodb

