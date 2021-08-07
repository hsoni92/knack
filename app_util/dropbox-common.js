
// Dropbox API Doc
// https://www.dropbox.com/developers/documentation/http/documentation#files-download

var path = require('path');
const colors = require('colors');
var request = require('request');
var fs = require('fs');

// const compositeObject = {
//   sourceFilePath: '',
//   destinationPath: '',
//   accessToken: "",
//   email: '',
//   alias: '',
//   password: "************",
// }

module.exports = {
  uploadFile: (compositeObject) => {
    const loginURL = "https://www.dropbox.com/h";
    const {
      sourceFilePath, destinationPath, accessToken,
      email, password, alias } = compositeObject;

    if (!fs.existsSync(sourceFilePath)) {
      console.log(`\nFile: ${sourceFilePath} does not exist. Please provide a valid file path.\n`.red);
      return
    }

    const content = fs.readFileSync(sourceFilePath);
    const dropboxArg = {
      path: `/${destinationPath}`,
      mode: 'overwrite',
      autorename: true,
      mute: false,
    }

    options = {
      method: "POST",
      url: 'https://content.dropboxapi.com/2/files/upload',
      headers: {
        "Content-Type": "application/octet-stream",
        "Authorization": `Bearer ${accessToken}`,
        "Dropbox-API-Arg": JSON.stringify(dropboxArg),
      },
      body: content
    };

    request(options, function (err, res, body) {
      process.env["NODE_TLS_REJECT_UNAUTHORIZED"] = 0;

      const isSuccessful = (err === null && res.statusCode === 200);
      const resultObject = {};
      const respBody = JSON.parse(body);
      resultObject.dropboxPath = respBody.path_display;
      resultObject.modificationTime = respBody.client_modified;
      resultObject.fileSize = respBody.size;
      resultObject.hash = respBody.content_hash;
      resultObject.status = isSuccessful ? "success".green : "failed".red;

      console.log(`\nUpload Status: ${resultObject.status}\n`.bold);
      if (isSuccessful) {
        Object.keys(resultObject).forEach(function (key) {
          var val = resultObject[key];
          console.log(`${key}: ${val}`);
        });
        console.log("\nAccess file from dropbox at:\n".bold)
        console.log(`Login: ${loginURL}`);
        console.log(`Dropbox Creds: ${email} / ${password}\n`);
      } else {
        console.log(`Error: ${err}`);
        console.log(`Status Code: ${res.statusCode}`);
      }
      console.log("\n\n");
    })
  },
  downloadFile: (compositeObject) => {
    const loginURL = "https://www.dropbox.com/h";
    const {
      remotePath, accessToken,
      email, password, alias } = compositeObject;

    const dropboxArg = {
      path: `${remotePath}`,
      mute: false
    }

    options = {
      method: "POST",
      url: 'https://content.dropboxapi.com/2/files/download',
      headers: {
        "Content-Type": "application/octet-stream",
        "Authorization": `Bearer ${accessToken}`,
        "Dropbox-API-Arg": JSON.stringify(dropboxArg),
      },
      body: content
    };

    request(options, function (err, res, body) {
      process.env["NODE_TLS_REJECT_UNAUTHORIZED"] = 0;

      const isSuccessful = (err === null && res.statusCode === 200);
      const resultObject = {};
      const respBody = JSON.parse(body);
      resultObject.dropboxPath = respBody.path_display;
      resultObject.modificationTime = respBody.client_modified;
      resultObject.fileSize = respBody.size;
      resultObject.hash = respBody.content_hash;
      resultObject.status = isSuccessful ? "success".green : "failed".red;

      console.log(`\nUpload Status: ${resultObject.status}\n`.bold);
      if (isSuccessful) {
        Object.keys(resultObject).forEach(function (key) {
          var val = resultObject[key];
          console.log(`${key}: ${val}`);
        });
        console.log("\nAccess file from dropbox at:\n".bold)
        console.log(`Login: ${loginURL}`);
        console.log(`Dropbox Creds: ${email} / ${password}\n`);
      } else {
        console.log(`Error: ${err}`);
        console.log(`Status Code: ${res.statusCode}`);
      }
      console.log("\n\n");
    })
  }
};