import { extend, get } from 'lodash-es';
import {
  encryptJSON,
  decryptJSON
} from './crypto-util.js';
import {
  getDefaultUserSchema,
  config
} from './common.js';
import { initializeApp } from 'firebase/app';
import { getVertexAI, getGenerativeModel } from 'firebase/vertexai-preview';
import {
  getAuth,
  updateProfile,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword
} from 'firebase/auth';
import {
  ref,
  listAll,
  getStorage
} from 'firebase/storage';

const firebaseConfig = {
  apiKey: "AIzaSyCv5_2GJF26Pt3a7BtV0Fz1s3vn-zME0ks",
  authDomain: get(config, 'default.firebase.authDomain', ''),
  projectId: "auth-service-001",
  storageBucket: get(config, 'default.firebase.storageBucket', ''),
  messagingSenderId: get(config, 'default.firebase.messagingSenderId', ''),
  appId: get(config, 'default.firebase.appId', ''),
  measurementId: get(config, 'default.firebase.measurementId', '')
};

const app = initializeApp(firebaseConfig);

const auth = getAuth(app);
const storage = getStorage(app);
const vertexAI = getVertexAI(app);

export const createUser = async (email, password, username = 'Icarus CLI', userData = getDefaultUserSchema()) => {
  try {
    const response = await createUserWithEmailAndPassword(auth, email, password);
    const encData = encryptJSON(userData, password);
    await updateProfile(auth.currentUser, {
      displayName: username,
      photoURL: JSON.stringify(encData)
    });
    return response;
  } catch (err) {
    return null;
  }
};

export const updateUser = async (email, password, userData = {}) => {
  try {
    await signInWithEmailAndPassword(auth, email, password);
    const encData = encryptJSON(userData, password);
    await updateProfile(auth.currentUser, {
      photoURL: JSON.stringify(encData)
    });
    return true;
  } catch (err) {
    console.log('failed: ', err);
    return false;
  }
};

export const login = async (email, password) => {
  try {
    await signInWithEmailAndPassword(auth, email, password);
    const userSpec = auth.currentUser.toJSON();
    extend(userSpec, { userData: decryptJSON(JSON.parse(userSpec.photoURL), password) });
    return userSpec;
  } catch (error) {
    return null;
  }
};

export const genAI = async (prompt = '') => {
  if (prompt === '') {
    console.log('No prompt provided.');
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
    const text = await response.text();
    console.log(text);
    return text;
  } catch (error) {
    console.error('Error Vertex AI:', error);
    throw error;
  }
};

export const listFiles = async (directoryPath) => {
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
};
