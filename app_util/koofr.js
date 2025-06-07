// https://app.koofr.net/developers
// https://app.koofr.net/developers/api
// https://koofr.eu/help/linking-koofr-with-desktops/how-to-generate-an-application-specific-password-in-koofr/
// https://koofr.github.io/node-koofr/

import path from 'path';
import fs from 'fs';
import { cloneDeep, get } from 'lodash-es';
import { STORAGE_KIND } from './constants.js';
import { getAccountSchema, getMatchesSchema } from './schema.js';
import { megabytesToGB, getFileExtension, sizeRange, hash } from './common.js';
import Koofr from './KoofrExtended.js';

const IS_DEBUG = false;

const koofrAuthenticate = async (email, password) => {
  const client = new Koofr('https://app.koofr.net');
  await client.authenticate(email, password);
  return client;
};

export const listSharedLinks = async (email, password) => {
  try {
    const client = await koofrAuthenticate(email, password);
    const mounts = await client.mounts();
    const mountId = mounts[0].id;
    const response = await client.linksList(mountId);
    return get(response, 'links', []);
  } catch (err) {
    throw err;
  }
};

export const getFileLink = async (email, password, filePath) => {
  try {
    const client = await koofrAuthenticate(email, password);
    const mounts = await client.mounts();
    const response = await client.linksList(mounts[0].id);
    const existingLinks = get(response, 'links', []);
    const foundLink = existingLinks.find(link => link.path.toLowerCase() === filePath.toLowerCase());
    if (foundLink) return get(foundLink, 'url');
    const link = await client.linksCreate(mounts[0].id, filePath);
    return get(link, 'url');
  } catch (err) {
    throw err;
  }
};

export const uploadFile = async ({ sourceFilePath, email, password }) => {
  if (!fs.existsSync(sourceFilePath)) {
    console.error(`\nFile: ${sourceFilePath} does not exist. Please provide a valid file path.\n`);
    return;
  }

  try {
    const client = await koofrAuthenticate(email, password);
    const mounts = await client.mounts();
    const mountId = mounts[0].id;
    const fileName = path.basename(sourceFilePath);
    const result = await client.filesUpload(mountId, sourceFilePath, fileName);
    console.log('Uploaded:', fileName, result);
  } catch (err) {
    console.error(err);
  }
};

export const downloadFile = async (remotePath, email, password) => {
  try {
    const client = await koofrAuthenticate(email, password);
    const mounts = await client.mounts();
    const mountId = mounts[0].id;
    const filename = path.basename(remotePath);
    const stream = fs.createWriteStream(`./${filename}`);
    await client.filesDownload(mountId, remotePath, stream);
    return `./${filename}`;
  } catch (err) {
    throw err;
  }
};

export const getAccount = async (email, password) => {
  try {
    const client = await koofrAuthenticate(email, password);
    const mounts = await client.mounts();
    const accountInfo = mounts[0];

    if (IS_DEBUG) console.log(accountInfo);

    const allocated = accountInfo.spaceTotal;
    const used = accountInfo.spaceUsed;
    const user = accountInfo.users[0] || {};

    const schema = cloneDeep(getAccountSchema);
    schema.account_id = accountInfo.id;
    schema.kind = STORAGE_KIND.KOOFR;
    schema.size = sizeRange(megabytesToGB(allocated));
    schema.name.given = user.name || '';
    schema.name.surname = user.name || '';
    schema.name.familiar = user.name || '';
    schema.name.display = `${user.name || ''}`;
    schema.name.abbreviated = user.name ? `${user.name.charAt(0)}${user.name.charAt(1)}` : '';
    schema.email = user.email || '';
    schema.email_verified = true;
    schema.disabled = false;
    schema.referral_link = '';
    schema.is_paired = false;
    schema.account_type = '';
    schema.root_info = {};

    schema.storage.used = used;
    schema.storage.allocation.allocated = allocated;
    schema.allocated = allocated;
    schema.used = used;
    schema.storageInGB.allocated = megabytesToGB(allocated);
    schema.storageInGB.used = megabytesToGB(used);

    if (IS_DEBUG) console.log('Account schema:', schema);
    return schema;
  } catch (err) {
    throw err;
  }
};

export const searchFile = async (email, password, query) => {
  try {
    const client = await koofrAuthenticate(email, password);
    const mounts = await client.mounts();
    const mountId = mounts[0].id;

    const response = await client.searchFiles({
      query: '',
      path: '/',
      mountId
    });

    const results = get(response, 'hits', []) || [];
    const filteredResults = results
      .filter(item => get(item, 'name', '').toLowerCase().includes(query.toLowerCase()))
      .map(file => {
        const schema = cloneDeep(getMatchesSchema);
        schema.id = hash(file.path);
        schema.mountId = mountId;
        schema.name = file.name;
        schema.client_modified = file.modified;
        schema.server_modified = file.modified;
        schema.rev = file.name;
        schema.size = parseInt(file.size, 10);
        schema.is_downloadable = true;
        schema.content_hash = hash(file.path);
        schema.fileExtension = getFileExtension(file.name);
        schema.path_lower = file.path.toLowerCase();
        schema.path_display = file.path;
        return schema;
      });

    if (IS_DEBUG) console.log('Search filtered results:', filteredResults);

    return { matches: filteredResults };
  } catch (err) {
    throw err;
  }
};


// (async () => {
//   // uploadFile({
//   //     sourceFilePath: '/Users/himanshu.soni/Documents/hsoni.email_nodes.json',
//   //     email: 'troy_5434@aol.com',
//   //     password: 'h3fv0pkygmjmj775'
//   // });
//   // const response = await getFileLink('troy_5434@aol.com', 'h3fv0pkygmjmj775', '/temp/cluster0.g2jr6cb.mongodb.net-mongodb-4.4.23-2024-06-15-19-22-52.json');
//   // const response = await listSharedLinks('troy_5434@aol.com', 'h3fv0pkygmjmj775');
//   // const response = await searchFile('troy_5434@aol.com', 'r4rrcfkwycheuo3v', '.23-2023-09-13-05-16-47');
//   const response = getAccount('troy_5434@aol.com', 'h3fv0pkygmjmj775');
//   console.log('response', response);
// })();