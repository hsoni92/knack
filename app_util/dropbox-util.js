													
//Name of the file : dropbox-file-upload.js
process.env["NODE_TLS_REJECT_UNAUTHORIZED"] = 0;
var path = require('path'); 
const colors = require('colors');
var request = require('request');
var fs = require('fs');
const { exit } = require('process');

var DBOX_URL = "https://www.dropbox.com/h".yellow;
var DBOX_EMAIL = "atlas4121@aol.com".yellow;
var DBOX_PASSWORD = "j************s";
var ACCESS_TOKEN = "1VpMQaHXNzAAAAAAAAAADLs3Y1Pghu2lqxOYmEG9G8JCt7YiLWYDBLvybpmNyb9f";
var FILENAME = 'build.zip';
DROPBOX_FOLDER_PATH = "HDESIGN_BUILD"
const apacheBuildZipLocation = `./apacheBuild/${FILENAME}`;

function checkFileExistsSync(filepath){
  let flag = true;
  try{
    fs.accessSync(filepath, fs.constants.F_OK);
  }catch(e){
    flag = false;
  }
  return flag;
}

console.log("\n");
console.log("===================".yellow)
console.log("| Dropbox Uploader |".yellow)
console.log("===================".yellow)
console.log("");

if (!checkFileExistsSync(apacheBuildZipLocation)) {
  console.log(`\nFile: ${apacheBuildZipLocation} does not exist. Please provide a valid file path.\n`.red);
  return
}

//reading the contents
var content = fs.readFileSync(apacheBuildZipLocation);
//write your folder name in place of YOUR_PATH_TO_FOLDER
// For example if the folder name is njera then we can write it in the following way :
// "Dropbox-API-Arg": "{\"path\": \"/njera/"+FILENAME+"\",\"mode\": \"overwrite\",\"autorename\": true,\"mute\": false}"
options = {
  method: "POST",
  url: 'https://content.dropboxapi.com/2/files/upload',
  headers: {
    "Content-Type": "application/octet-stream",
    "Authorization": "Bearer " + ACCESS_TOKEN,
    "Dropbox-API-Arg": "{\"path\": \"/"+DROPBOX_FOLDER_PATH+"/"+FILENAME+"\",\"mode\": \"overwrite\",\"autorename\": true,\"mute\": false}",
  },
  body:content
};

request(options,function(err, res, body){
  const isSuccessful = (err === null && res.statusCode === 200);
  const resultObject = {};
  const respBody = JSON.parse(body);
  resultObject.dropboxPath = respBody.path_display;
  resultObject.modificationTime = respBody.client_modified;
  resultObject.fileSize = respBody.size;
  resultObject.hash = respBody.content_hash;
  resultObject.status = isSuccessful ? "success".green: "failed".red;

  console.log(`\nUpload Status: ${resultObject.status}\n`.bold);
  if (isSuccessful) {
      Object.keys(resultObject).forEach(function(key) {
          var val = resultObject[key];
          console.log(`${key}: ${val}`);   
      });
      console.log("\nFor Manual Deployment use build from Dropbox:\n".bold)
      console.log(`Login: ${DBOX_URL}`);
      console.log(`Dropbox Creds: ${DBOX_EMAIL} / ${DBOX_PASSWORD}\n`);
  } else {
      console.log(`Error: ${err}`);
      console.log(`Status Code: ${res.statusCode}`);
  }
  console.log("\n\n");
 })