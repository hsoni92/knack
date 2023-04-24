
// Dropbox API Doc::
// https://www.dropbox.com/developers/documentation/http/documentation#files-download
// https://www.npmjs.com/package/dropbox-v2-api
// https://github.com/adasq/dropbox-v2-api/blob/master/EXAMPLES.md

var path = require('path');
const _ = require('lodash');
var fs = require('fs');
const dropboxV2Api = require('dropbox-v2-api');

const IS_DEBUG = false;

const listSharedLinks = (accessToken, path) => {
  return new Promise((resolve, reject) => {
    const dropbox = dropboxV2Api.authenticate({
      token: accessToken
    });
    dropbox({
      resource: 'sharing/list_shared_links',
      parameters: {
        'path': path
      }
    }, (err, result, response) => {
      if (err) {
        reject(err);
      }
      resolve(result);
    });
  });
};

const transformID = (id) => {
  let counter = 0;
  let response = id.split(':')[1].toLowerCase().replace('pc_', '').replace('_', '').replace('-', '');
  response = response.split('');
  const result = [];
  for (let index = 0; index < response.length; index++) {
    const char = response[index];
    if (char === 'a') {
      const charNext = response[index + 1 % response.length];
      if (charNext === 'a') {
        counter++;
      } else {
        result.push(`${char}${counter}`);
      }
    } else {
      result.push(char);
    }
  }
  return result.join('');
}

module.exports = {
  transformID,
  listSharedLinks,
  getFileLink: (accessToken, path) => {
    return new Promise((resolve, reject) => {
      const dropbox = dropboxV2Api.authenticate({
        token: accessToken
      });
      dropbox({
        resource: 'sharing/create_shared_link_with_settings',
        parameters: {
          'path': path,
          'settings': {
            'audience': 'public',
            'access': 'viewer',
            'requested_visibility': 'public',
            'allow_download': true
          }
        }
      }, (err, result, response) => {
        if (err) {
          const errTag = _.get(err, 'error[\'.tag\']');
          if (errTag === 'shared_link_already_exists') {
            resolve(listSharedLinks(accessToken, path));
          }
          reject(err);
        }
        resolve(result);
      });
    });
  },
  uploadFile: (compositeObject) => {
    const {
      sourceFilePath, destinationPath, accessToken,
      email, password, alias } = compositeObject;
    console.log(compositeObject);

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
    });
  },
  downloadFile: (remotePath, accessToken) => {
    return new Promise((resolve, reject) => {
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
        if (err) {
          reject(err);
        }
        resolve(result);
      }).pipe(fs.createWriteStream(`./${filename}`));
    });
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
          const allocated = _.get(result_su, 'allocation.allocated');
          const used = _.get(result_su, 'used');
          Object.assign(result_ca || {}, { storage: result_su })
          Object.assign(result_ca || {}, { allocated, used })
          if (IS_DEBUG) {
            console.log(result_ca);
          }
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