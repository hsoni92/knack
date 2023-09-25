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

const defaultSpec = {
	nvpn: {
		username: 'himanshu.soni',
		email: 'himanshu.soni@nutanix.com',
		password: 'Nutanix/1992'
	},
	devvm: {
		ip: '10.48.209.20',
		username: 'himanshu.soni',
		password: 'Nutanix/4u'
	},
	gerrit: {
		username: 'himanshu.soni',
		password: 'vIqX1DoWSuDa32wEToT9wyesrr6BhvHf/8H3GWMDJA'
	},
	artemis: {
    appId: 'application-0-ayjmm',
    endpoint: 'https://ap-south-1.aws.data.mongodb-api.com/app/data-oatsj/endpoint/data/v1',
    apiKey: '3TxPO8BsC30ZHYYnuZE0i31Uhwfrw21vd8HEoDuNcngtwNdB2t8bHJimdMRHvoct',
		database: 'hsoni',
    cluster: 'Cluster0',
    dataSource: 'service-cluster-0',
		collection: 'artemis_nodes',
		uri: 'mongodb+srv://hsoni92:jonathandavis@cluster0.g2jr6cb.mongodb.net'
	},
	db: {
		mongodb: ['mongodb+srv://hsoni92:jonathandavis@cluster0.g2jr6cb.mongodb.net'],
		firebasedb: []
	},
	switches: {
		use_remote_cluster_db: false,
		load_artemis_bash: true,
		load_devvm_bash: true,
		load_ntnx_bash: true,
		load_generic_bash: true,
		github_repo_prefix: false
	},
	branch: 'main'
};

module.exports = {
  createUser: async (email, password, username = 'Icarus CLI', userData = defaultSpec) => {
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
  login: async (email, password) => {
    try {
      await signInWithEmailAndPassword(auth, email, password);
      const userSpec = auth.currentUser.toJSON();
      extend(userSpec, { userData: decryptJSON(JSON.parse(userSpec.photoURL), password)});
      return userSpec;
    } catch (error) {
      return null;
    }
  }
}
