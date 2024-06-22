const { extend, get } = require('lodash');
const {
  encryptJSON,
  decryptJSON
} = require('./crypto-util.js');
const {
  getDefaultUserSchema
} = require('./common.js');
const {
  initializeApp
} = require("firebase/app");
const {
  getVertexAI,
  getGenerativeModel
} = require("firebase/vertexai-preview");
const {
  getAuth,
  updateProfile,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword
} = require("firebase/auth");
const {
  ref,
  listAll,
  getStorage
} = require("firebase/storage");

// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries
// Your web app's Firebase configuration

const file_path = __filename;
config_path = file_path.replace('app_util/firebase.js', 'local-config.json');
let config = {};
try {
    config = require(config_path);
} catch {
    console.log(`config file not found. Path: ${config_path}`);
}

const firebaseConfig = {
  apiKey: "AIzaSyCv5_2GJF26Pt3a7BtV0Fz1s3vn-zME0ks",
  authDomain: get(config, 'firebase.authDomain', ''),
  projectId: "auth-service-001",
  storageBucket: get(config, 'firebase.storageBucket', ''),
  messagingSenderId: get(config, 'firebase.messagingSenderId', ''),
  appId: get(config, 'firebase.appId', ''),
  measurementId: get(config, 'firebase.measurementId', '')
};

const app = initializeApp(firebaseConfig);

const auth = getAuth(app);
const storage = getStorage(app);
const vertexAI = getVertexAI(app);

module.exports = {
  // Auth
  createUser: async (email, password, username = 'Icarus CLI', userData = getDefaultUserSchema()) => {
    try {
      const response = await createUserWithEmailAndPassword(auth, email, password);
      const encData = encryptJSON(userData, password);
      updateProfile(auth.currentUser, {
        displayName: username,
        photoURL: JSON.stringify(encData)
      });
      return response;
    } catch (err) {
      return null;
    }
  },
  updateUser: async (email, password, userData = {}) => {
    try {
      await signInWithEmailAndPassword(auth, email, password);
      const encData = encryptJSON(userData, password);
      updateProfile(auth.currentUser, {
        photoURL: JSON.stringify(encData)
      });
      return true;
    } catch (err) {
      console.log('failed: ', err);
      return false;
    }
  },
  login: async (email, password) => {
    try {
      await signInWithEmailAndPassword(auth, email, password);
      const userSpec = auth.currentUser.toJSON();
      extend(userSpec, { userData: decryptJSON(JSON.parse(userSpec.photoURL), password)});
      return userSpec;
    } catch (error) {
      return null;
    }
  },
  // Gemini
  genAI: async (prompt = '') => {
    if (prompt === '') {
      console.log('No prompt provided.')
      return null;
    }
    const fetchModule = await import('node-fetch');
    global.fetch = fetchModule.default;
    global.Headers = fetchModule.Headers;
    global.Request = fetchModule.Request;
    global.Response = fetchModule.Response;
    try {
      const model = getGenerativeModel(vertexAI, { model: "gemini-1.5-flash" });
      const result = await model.generateContent(prompt);
      const response = result.response;
      const text = response.text();
      console.log(text);
      return text;
    } catch (error) {
      console.error('Error Vertex AI:', error);
      throw error;
    }
  },
  // Storage
  listFiles: async (directoryPath) => {
    try {
      const storageRef = ref(storage, directoryPath);
      const fileList = await listAll(storageRef);
      const fileItems = fileList.items.map(itemRef => itemRef.fullPath);
      console.log('Files in directory:', fileItems);
      return fileItems;
    } catch (error) {
      console.error('Error listing files:', error);
      throw error;
    }
  }
}
