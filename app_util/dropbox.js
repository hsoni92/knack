
// Dropbox API Doc::
// https://www.dropbox.com/developers/documentation/http/documentation#files-download
// https://www.npmjs.com/package/dropbox-v2-api
// https://github.com/adasq/dropbox-v2-api/blob/master/EXAMPLES.md

var path = require('path');
const { cloneDeep, get } = require('lodash');
const { STORAGE_KIND } = require('./constants');
var fs = require('fs');
const {
  getAccountSchema
} = require('./schema');
const {
  bytesToGB,
  sizeRange
} = require('./common');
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
  if (!(id.includes(':'))) {
    return id;
  }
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
          const errTag = get(err, 'error[\'.tag\']');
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
          const allocated = get(result_su, 'allocation.allocated');
          const used = get(result_su, 'used');
          if (IS_DEBUG) {
            console.log(result_ca);
          }
          // Structuring response with schema
          const schema = cloneDeep(getAccountSchema);
          schema.account_id = get(result_ca,'account_id');
          schema.kind = STORAGE_KIND.DROPBOX;
          schema.size = sizeRange(bytesToGB(allocated));
          schema.name.given = get(result_ca,'name.given_name');
          schema.name.surname = get(result_ca,'name.surname');
          schema.name.familiar = get(result_ca,'name.familiar_name');
          schema.name.display = get(result_ca,'name.display_name');
          schema.name.abbreviated = get(result_ca,'name.abbreviated_name');
          schema.email = get(result_ca,'email');
          schema.email_verified = get(result_ca,'email_verified');
          schema.disabled = get(result_ca,'disabled');
          schema.referral_link = get(result_ca,'referral_link');
          schema.is_paired = get(result_ca,'is_paired');
          schema.account_type = get(result_ca,'account_type');
          schema.root_info = get(result_ca,'root_info');

          schema.storage.used = used;
          schema.storage.allocation.allocated = allocated;
          schema.allocated = allocated;
          schema.used = used;
          schema.storageInGB.allocated = bytesToGB(allocated);
          schema.storageInGB.used = bytesToGB(used);

          resolve(schema);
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