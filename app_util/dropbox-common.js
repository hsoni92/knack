
// Dropbox API Doc::
// https://www.dropbox.com/developers/documentation/http/documentation#files-download
// https://www.npmjs.com/package/dropbox-v2-api
// https://github.com/adasq/dropbox-v2-api/blob/master/EXAMPLES.md

var path = require('path');
const _ = require('lodash');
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
    const {
      remotePath, accessToken } = compositeObject;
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
  },
  getAccount: (accessToken) => {
    return new Promise((resolve, reject) => {
      const dropbox = dropboxV2Api.authenticate({
        token: accessToken
      });
      dropbox({
        resource: 'users/get_current_account',
        parameters: {}
      }, (err, result_ca, response) => {
        dropbox({
          resource: 'users/get_space_usage',
          parameters: {
          }
        }, (err, result_su, response) => {
          // console.log('result_su', result_su);
          const allocated = _.get(result_su, 'allocation.allocated');
          const used = _.get(result_su, 'used');
          Object.assign(result_ca || {}, { storage: result_su })
          Object.assign(result_ca || {}, { allocated, used })
          resolve(result_ca);
        });
      });
    });
  },
  searchFile: (accessToken, query) => {
    return new Promise((resolve, reject) => {
      const dropbox = dropboxV2Api.authenticate({
        token: accessToken
      });
      dropbox({
        resource: 'files/search',
        parameters: {
          'path': '',
          'query': query,
          'start': 0,
          'max_results': 100,
          'mode': 'filename'
        }
      }, (err, result, response) => {
          resolve(result);
      });
    });
  }
};