const axios = require('axios');
// https://docs.pcloud.com/methods/folder/listfolder.html

const { Storage, File, API } = require('megajs');
const { cloneDeep, get, has } = require('lodash');
const { STORAGE_KIND } = require('./constants');
const {
  getAccountSchema,
  getMatchesSchema,
  nameObjectFormatter
} = require('./schema');
const {
  bytesToGB,
  sizeRange,
  getFileExtension
} = require('./common');

const searchFile = async (email, password, query) => {
    let filesList = [];
    const _transformToFilesList = (node, currentPath = '', filesList = []) => {
        if (node.isfolder && node.contents) {
            node.contents.forEach((content) => {
                const newPath = `${currentPath}/${content.name}`;
                _transformToFilesList(content, newPath, filesList);
            });
        } else {
            filesList.push({
                path: currentPath,
                ...node,
            });
        }
        return filesList;
    };
    const url = 'http://api.pcloud.com/listfolder';
    const params = {
        folderid: 0,
        recursive: 1,
        metadata: 1,
        logout: 1,
        username: email,
        password,
    };
    try {
        const response = await axios.get(url, { params });
        filesList = _transformToFilesList(get(response, 'data.metadata', {}), '');
    } catch (error) {
        // Do nothing
    }
  const files = filesList.filter(file => file.name.includes(query));
  const matches = files.map(file => {
    const schema = cloneDeep(getMatchesSchema);
    schema.id = get(file, 'id');
    schema.name = get(file, 'name');
    schema.client_modified = get(file, 'created');
    schema.server_modified = get(file, 'modified');
    schema.rev = get(file, 'hash');
    schema.size = parseInt(get(file, 'size', 0), 10);
    schema.is_downloadable = get(file, 'downloadable', true);
    schema.content_hash = get(file, 'hash');
    schema.fileExtension = getFileExtension(get(file, 'name'));
    schema.path_lower = get(file, 'path', '').toLowerCase();
    schema.path_display = get(file, 'path', '');
    return schema;
  });
  return {
    matches
  };
}

const getFileLink = async (email, password, nodeId) => {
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

const getAccount = async (email, password) => {
    let accountInfo = {};
    const url = 'http://api.pcloud.com/userinfo';
    const params = {
        getauth: 1,
        logout: 1,
        username: email,
        password,
    };
    try {
        const response = await axios.get(url, { params });
        accountInfo = response.data;
    } catch (error) {
        // Do nothing
    }

    const used = get(accountInfo, 'usedquota', 0);
    const allocated = get(accountInfo, 'freequota', 0);

    // Structuring response with schema
    const schema = cloneDeep(getAccountSchema);
    schema.account_id = get(accountInfo, 'userid');
    schema.kind = STORAGE_KIND.PCLOUD;
    schema.size = sizeRange(bytesToGB(allocated));
    schema.name = nameObjectFormatter(get(accountInfo, 'email', '').split('@')[0]);
    schema.email = get(accountInfo, 'email', '');
    schema.email_verified = get(accountInfo, 'emailverified');
    schema.disabled = !(!!get(accountInfo, 'userid'));
    schema.referral_link = get(accountInfo, 'auth', '');
    schema.is_paired = get(accountInfo, 'haspaidrelocation', false);

    schema.storage.used = used;
    schema.storage.allocation.allocated = allocated;
    schema.allocated = allocated;
    schema.used = used;
    schema.storageInGB.allocated = bytesToGB(allocated);
    schema.storageInGB.used = bytesToGB(used);
    return schema;
}

module.exports = {
  searchFile,
  getAccount,
  getFileLink
};
