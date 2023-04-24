// mongosh "mongodb+srv://cluster0.g2jr6cb.mongodb.net/myFirstDatabase" --apiVersion 1 --username hsoni92
// https://www.npmjs.com/package/mongodb
// https://cloud.mongodb.com/
// https://accounts.google.com/o/oauth2/auth/oauthchooseaccount?state=NUxUME0xU2wvQjJFYmZQcE81cllacTlpUXVwRGRmK1g0cmRpNi9ETG5mazMrVi9MSHNndVRGalNsejZSc3Q4Sw&client_id=971390087100-nq1pekkjvhenn2898dr3b7fm7dcl1cjc.apps.googleusercontent.com&redirect_uri=https%3A%2F%2Fauth.mongodb.com%2Foauth2%2Fv1%2Fauthorize%2Fcallback&response_type=code&display=page&scope=email%20openid%20profile&service=lso&o2v=1&flowName=GeneralOAuthFlow

const { MongoClient } = require("mongodb");

const IS_DEBUG = false;

const CRED = {
  USER: 'hsoni92',
  PASSWORD: 'jonathandavis',
  CLUSTER: 'cluster0.g2jr6cb'
};

const uriDefault =
  `mongodb+srv://${CRED.USER}:${CRED.PASSWORD}@${CRED.CLUSTER}.mongodb.net`;

let MongoConnect = class {
  constructor(dbName, colName, uri) {
    this.dbName = dbName;
    this.colName = colName;
    this.uri = uri ? uri : uriDefault;
  }

  info = () => {
    if (IS_DEBUG) {
      console.log('');
      console.log(`-- MongoDB Atlas --`);
      console.log(`Fetching from: Database: ${this.dbName}, Collection: ${this.colName}`);
      console.log(`URI: ${this.uri}`);
      console.log('');
    }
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
