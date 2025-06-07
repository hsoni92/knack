// Dropbox API Doc::
// https://www.dropbox.com/developers/documentation/http/documentation#files-download
// https://www.npmjs.com/package/dropbox-v2-api
// https://github.com/adasq/dropbox-v2-api/blob/master/EXAMPLES.md

import path from 'path';
import fs from 'fs';
import { cloneDeep, get } from 'lodash-es';
import { STORAGE_KIND } from './constants.js';
import { getAccountSchema } from './schema.js';
import { bytesToGB, sizeRange } from './common.js';
import dropboxV2Api from 'dropbox-v2-api';

const IS_DEBUG = false;

export const listSharedLinks = (accessToken, pathArg) => {
  return new Promise((resolve, reject) => {
    const dropbox = dropboxV2Api.authenticate({ token: accessToken });
    dropbox(
      {
        resource: 'sharing/list_shared_links',
        parameters: { path: pathArg }
      },
      (err, result) => {
        if (err) reject(err);
        else resolve(result);
      }
    );
  });
};

export const transformID = (id) => {
  if (!id.includes(':')) return id;
  let counter = 0;
  let response = id
    .split(':')[1]
    .toLowerCase()
    .replace('pc_', '')
    .replace('_', '')
    .replace('-', '')
    .split('');
  const result = [];
  for (let index = 0; index < response.length; index++) {
    const char = response[index];
    if (char === 'a') {
      const charNext = response[(index + 1) % response.length];
      if (charNext === 'a') {
        counter++;
      } else {
        result.push(`${char}${counter}`);
        counter = 0;
      }
    } else {
      result.push(char);
    }
  }
  return result.join('');
};

export const getFileLink = (accessToken, pathArg) =>
  new Promise((resolve, reject) => {
    const dropbox = dropboxV2Api.authenticate({ token: accessToken });
    dropbox(
      {
        resource: 'sharing/create_shared_link_with_settings',
        parameters: {
          path: pathArg,
          settings: {
            audience: 'public',
            access: 'viewer',
            requested_visibility: 'public',
            allow_download: true
          }
        }
      },
      (err, result) => {
        if (err) {
          const errTag = get(err, "error['.tag']");
          if (errTag === 'shared_link_already_exists') {
            resolve(listSharedLinks(accessToken, pathArg));
            return;
          }
          reject(err);
        } else {
          resolve(result);
        }
      }
    );
  });

export const uploadFile = ({
  sourceFilePath,
  destinationPath,
  accessToken,
  email,
  password,
  alias
}) => {
  if (!fs.existsSync(sourceFilePath)) {
    console.log(
      `\nFile: ${sourceFilePath} does not exist. Please provide a valid file path.\n`
    );
    return;
  }

  const dropbox = dropboxV2Api.authenticate({ token: accessToken });

  dropbox(
    {
      resource: 'files/upload',
      parameters: {
        path: `/${destinationPath}`
      },
      readStream: fs.createReadStream(sourceFilePath)
    },
    (err, result) => {
      if (err) {
        console.error('Upload error:', err);
      } else {
        console.log('Upload result:', result);
      }
    }
  );
};

export const downloadFile = (remotePath, accessToken) =>
  new Promise((resolve, reject) => {
    const filename = path.basename(remotePath);
    const dropbox = dropboxV2Api.authenticate({ token: accessToken });
    const req = dropbox({
      resource: 'files/download',
      parameters: { path: remotePath }
    });
    const writeStream = fs.createWriteStream(`./${filename}`);

    req.on('error', (err) => reject(err));
    req.pipe(writeStream);
    writeStream.on('finish', () => resolve({ filename }));
  });

export const getAccount = (accessToken) =>
  new Promise((resolve, reject) => {
    const dropbox = dropboxV2Api.authenticate({ token: accessToken });

    dropbox(
      { resource: 'users/get_current_account', parameters: {} },
      (err, result_ca) => {
        if (err) {
          reject(err);
          return;
        }
        dropbox(
          { resource: 'users/get_space_usage', parameters: {} },
          (err, result_su) => {
            if (err) {
              reject(err);
              return;
            }
            const allocated = get(result_su, 'allocation.allocated');
            const used = get(result_su, 'used');
            if (IS_DEBUG) {
              console.log(result_ca);
            }
            const schema = cloneDeep(getAccountSchema);
            schema.account_id = get(result_ca, 'account_id');
            schema.kind = STORAGE_KIND.DROPBOX;
            schema.size = sizeRange(bytesToGB(allocated));
            schema.name.given = get(result_ca, 'name.given_name');
            schema.name.surname = get(result_ca, 'name.surname');
            schema.name.familiar = get(result_ca, 'name.familiar_name');
            schema.name.display = get(result_ca, 'name.display_name');
            schema.name.abbreviated = get(result_ca, 'name.abbreviated_name');
            schema.email = get(result_ca, 'email');
            schema.email_verified = get(result_ca, 'email_verified');
            schema.disabled = get(result_ca, 'disabled');
            schema.referral_link = get(result_ca, 'referral_link');
            schema.is_paired = get(result_ca, 'is_paired');
            schema.account_type = get(result_ca, 'account_type');
            schema.root_info = get(result_ca, 'root_info');
            schema.storage.used = used;
            schema.storage.allocation.allocated = allocated;
            schema.allocated = allocated;
            schema.used = used;
            schema.storageInGB.allocated = bytesToGB(allocated);
            schema.storageInGB.used = bytesToGB(used);
            resolve(schema);
          }
        );
      }
    );
  });

export const searchFile = (accessToken, query) =>
  new Promise((resolve, reject) => {
    const dropbox = dropboxV2Api.authenticate({ token: accessToken });
    dropbox(
      {
        resource: 'files/search',
        parameters: {
          path: '',
          query,
          start: 0,
          max_results: 100,
          mode: 'filename'
        }
      },
      (err, result) => {
        if (err) reject(err);
        else resolve(result);
      }
    );
  });
