const { extend } = require('lodash');
const {
  encryptJSON,
  decryptJSON
} = require('./crypto-util.js');
const {
  initializeApp
} = require("firebase/app");
const {
  getAuth,
  updateProfile,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword
} = require("firebase/auth");

// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries
// Your web app's Firebase configuration

const firebaseConfig = {
  apiKey: "AIzaSyCv5_2GJF26Pt3a7BtV0Fz1s3vn-zME0ks",
  projectId: "auth-service-001",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

module.exports = {
  createUser: async (username = 'Icarus CLI', email, password, userData = {}) => {
    const response = await createUserWithEmailAndPassword(auth, email, password);
    const encData = encryptJSON(userData, password);
    updateProfile(auth.currentUser, {
      displayName: username,
      photoURL: JSON.stringify(encData)
    });
    console.log(response);
    return response;
  },
  login: async (email, password) => {
    try {
      await signInWithEmailAndPassword(auth, email, password);
      const userSpec = auth.currentUser.toJSON();
      extend(userSpec, { userData: decryptJSON(JSON.parse(userData.photoURL), password)})
      console.log('userSpec', userSpec);
    } catch (error) {
      console.log(error);
    }
  }
}
