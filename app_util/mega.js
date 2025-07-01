// https://mega.js.org/
// https://mega.js.org/docs/api

import { Storage } from 'megajs';
import { cloneDeep, get, has } from 'lodash-es';
import { STORAGE_KIND } from './constants.js';
import {
  getAccountSchema,
  getMatchesSchema,
  nameObjectFormatter
} from './schema.js';
import {
  bytesToGB,
  sizeRange,
  getFileExtension
} from './common.js';

export const searchFile = async (email, password, query) => {
  const storage = new Storage({
    email,
    password,
    userAgent: 'ArtemisClient/1.0'
  });
  try {
    await storage.ready;
  } catch (e) {
    return {
      matches: []
    };
  }
  const files = Object.values(storage.files).filter(file => file.name.includes(query));

  const filesWithPath = files.map(file => {
    let filePath = '';
    let parentId = file.parent.nodeId;
    while (true) {
      const folder = storage.files[parentId];
      filePath = `${folder.name}/${filePath}`;
      if (!has(folder, 'parent.nodeId')) {
        break;
      }
      parentId = folder.parent.nodeId;
    }
    filePath = `/${filePath}${file.name}`;

    const schema = cloneDeep(getMatchesSchema);
    schema.id = file.nodeId;
    schema.name = file.name;
    schema.client_modified = file.timestamp;
    schema.server_modified = file.timestamp;
    schema.rev = file.name;
    schema.size = parseInt(file.size, 10);
    schema.is_downloadable = file.shared;
    schema.content_hash = file.attributes.c;
    schema.fileExtension = getFileExtension(file.name);
    schema.path_lower = filePath.toLowerCase();
    schema.path_display = filePath;
    return schema;
  });
  storage.close();
  return {
    matches: filesWithPath
  };
}

export const uploadFile = async (email, password, filePath, fileName) => {
  const fs = await import('fs');
  const storage = new Storage({
    email,
    password,
    keepalive: false,
    autologin: true,
    userAgent: 'ArtemisClient/1.0'
  });

  try {
    await storage.ready;
    const fileStream = fs.createReadStream(filePath);
    const upload = storage.upload(fileName, fileStream);
    await new Promise((resolve, reject) => {
      upload.on('complete', resolve);
      upload.on('error', reject);
    });
    storage.close();
    return { success: true, message: 'File uploaded successfully' };
  } catch (e) {
    storage.close();
    return { success: false, message: e.message };
  }
};

export const getFileLink = async (email, password, nodeId) => {
  const storage = new Storage({
    email,
    password,
    keepalive: false,
    autologin: true,
    userAgent: 'ArtemisClient/1.0'
  });

  let tries = 0;
  while (tries < 3) {
    try {
      await storage.ready;
      break;
    } catch (e) {
      tries++;
    }
  }
  const link = await storage.files[nodeId].link();
  storage.close();
  return link;
}

export const getAccount = async (email, password) => {
  let accountInfo = {};
  const storage = new Storage({
    email,
    password,
    keepalive: false,
    autologin: true,
    userAgent: 'ArtemisClient/1.0'
  });

  let tries = 0;
  while (tries < 3) {
    try {
      await storage.ready;
      accountInfo = await storage.getAccountInfo();
      break; // break out of loop if successful
    } catch (e) {
      console.log('e', email, e);
      tries++;
    }
  }

  if (tries === 3) return null;

  storage.close();

  const used = get(accountInfo, 'spaceUsed', 0);
  const allocated = get(accountInfo, 'spaceTotal', 0);

  // Structuring response with schema
  const schema = cloneDeep(getAccountSchema);
  schema.account_id = get(storage, 'user');
  schema.kind = STORAGE_KIND.MEGA;
  schema.size = sizeRange(bytesToGB(allocated));
  schema.name = nameObjectFormatter(get(storage, 'name', ''));
  schema.email = get(storage, 'email');
  schema.email_verified = !!get(storage, 'email');
  schema.disabled = !(!!get(storage, 'sid'));
  schema.referral_link = get(storage, 'referral_link', '');
  schema.is_paired = get(storage, 'is_paired', false);

  schema.storage.used = used;
  schema.storage.allocation.allocated = allocated;
  schema.allocated = allocated;
  schema.used = used;
  schema.storageInGB.allocated = bytesToGB(allocated);
  schema.storageInGB.used = bytesToGB(used);
  return schema;
};

// searchFile(EMAIL, PASSWORD, 'yml');
// getAccount(EMAIL, PASSWORD);
