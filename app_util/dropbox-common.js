
// Dropbox API Doc::
// https://www.dropbox.com/developers/documentation/http/documentation#files-download
// https://www.npmjs.com/package/dropbox-v2-api
// https://github.com/adasq/dropbox-v2-api/blob/master/EXAMPLES.md

var path = require('path');
const colors = require('colors');
var request = require('request');
var fs = require('fs');
const dropboxV2Api = require('dropbox-v2-api');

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

    // create session ref:
    const dropbox = dropboxV2Api.authenticate({
      token: accessToken
    });

    dropbox({
      resource: 'files/upload',
      parameters: {
        path: `/${destinationPath}`
      },
      readStream: fs.createReadStream(sourceFilePath)
    }, (err, result, response) => {
      console.log(result);
      // console.log(response);
    });
  },
  downloadFile: (compositeObject) => {
    const loginURL = "https://www.dropbox.com/h";
    const {
      remotePath, accessToken,
      email, password, alias } = compositeObject;
    const filename = path.basename(remotePath);

    // create session ref:
    const dropbox = dropboxV2Api.authenticate({
      token: accessToken
    });

    dropbox({
      resource: 'files/download',
      parameters: {
        path: remotePath
      }
    }, (err, result, response) => {
      console.log(result);
    }).pipe(fs.createWriteStream(`./${filename}`));
  }
};