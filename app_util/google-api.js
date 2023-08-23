/*
 * https://github.com/googleapis/google-api-nodejs-client
 * https://googleapis.dev/nodejs/googleapis/latest/drive/index.html
 */

const { google } = require("googleapis");
var fs = require('fs');
const { get, omit, cloneDeep } = require("lodash");
const {
  getAccountSchema,
  getMatchesSchema
} = require('./schema');

const {
  csvToJSON,
  bytesToGB,
  sizeRange
} = require('./common.js');


// Helper function to get all folders in the Google Drive account
const getAllFolders = async (googleDriveInstance) => {
  const folders = [];
  let nextPageToken = null;

  do {
    const res = await googleDriveInstance.files.list({
      q: "mimeType='application/vnd.google-apps.folder'",
      fields: "nextPageToken, files(id, name, parents)",
      pageToken: nextPageToken,
    });

    folders.push(...res.data.files);
    nextPageToken = res.data.nextPageToken;
  } while (nextPageToken);

  return folders;
};

// Helper function to get the file path from the root folder
const getPathForFile = (file, allFolders) => {
  const path = [file.name];
  let parentId = file.parents[0];

  while (parentId && parentId !== "root") {
    const parentFolder = allFolders.find(folder => folder.id === parentId);
    if (parentFolder) {
      path.unshift(parentFolder.name);
      parentId = parentFolder.parents ? parentFolder.parents[0] : null;
    } else {
      parentId = null;
    }
  }

  // Add the root folder to the beginning of the path
  path.unshift("root");

  return `/${path.join("/")}`;
};

class GSheet {
  constructor(keyFile = null, sheetId = null) {
    this.auth = new google.auth.GoogleAuth({
      keyFile: keyFile || 'keys.json',
      scopes: 'https://www.googleapis.com/auth/spreadsheets'
    });
    this.spreadsheetId = sheetId || '1L7mPHcZ6QzkzFUrRY_YZlVavA9FGtZEelpzvNnlGWX8';
  }

  read = async (range) => {
    const authClientObject = await this.auth.getClient();
    const googleSheetsInstance = google.sheets({ version: "v4", auth: authClientObject });
    const readData = await googleSheetsInstance.spreadsheets.values.get({
      auth: this.auth,
      spreadsheetId: this.spreadsheetId,
      range
    });
    console.log(csvToJSON(readData.data.values));
  }

  write = async (range, input) => {
    // Input Example:
    // [
      // ["Git followers tutorial", "Mia Roberts"]
      // ["Git followers tutorial", "Mia Roberts"]
      // ["Git followers tutorial", "Mia Roberts"]
    // ]
    const authClientObject = await this.auth.getClient();
    const googleSheetsInstance = google.sheets({ version: "v4", auth: authClientObject });
    const readData = await googleSheetsInstance.spreadsheets.values.append({
      auth: this.auth,
      spreadsheetId: this.spreadsheetId,
      range,
      valueInputOption: "USER_ENTERED",
      resource: {
        values: input,
      },
    });
    console.log(readData);
  }
};

class GDrive {
  constructor(client_email = null, private_key = null) {
    this.auth = new google.auth.GoogleAuth({
      credentials: {
        client_email,
        private_key
      },
      scopes: [
        'https://www.googleapis.com/auth/drive',
        'https://www.googleapis.com/auth/drive.appdata',
        'https://www.googleapis.com/auth/drive.file',
        'https://www.googleapis.com/auth/drive.metadata',
        'https://www.googleapis.com/auth/drive.metadata.readonly',
        'https://www.googleapis.com/auth/drive.photos.readonly',
        'https://www.googleapis.com/auth/drive.readonly',
      ]
    });
  }

  listFiles = async () => {
    const authClientObject = await this.auth.getClient();
    const googleDriveInstance = google.drive({ version: 'v3', auth: authClientObject });
    const res = await googleDriveInstance.files.list({
      pageSize: 1000,
      fields: 'nextPageToken, files(*)'
    });
    const files = res.data.files;
    if (files.length === 0) {
      console.log('No files found.');
      return;
    }
    return files;
  }

  getSharedLink = async (fileId) => {
    const authClientObject = await this.auth.getClient();
    const googleDriveInstance = google.drive({ version: 'v3', auth: authClientObject });
    await googleDriveInstance.permissions.create({
      fileId: fileId,
      requestBody: {
      role: 'reader',
      type: 'anyone',
      },
    });
    const response = await googleDriveInstance.files.get({
      fileId,
      fields: 'webViewLink, webContentLink',
    });
    const downloadURL = get(response, 'data.webViewLink');
    return downloadURL;
  }

  downloadToDisk = async (fileId, fileName) => {
    const authClientObject = await this.auth.getClient();
    const googleDriveInstance = google.drive({ version: 'v3', auth: authClientObject });
    const response = await googleDriveInstance.files.get({
      fileId,
      alt: 'media',
    }, { responseType: 'stream' });
    response.data.pipe(fs.createWriteStream(fileName));
  }

  searchFile = async (query) => {
    const authClientObject = await this.auth.getClient();
    const googleDriveInstance = google.drive({ version: 'v3', auth: authClientObject });
    // Search for files matching the query
    const res = await googleDriveInstance.files.list({
      q: `name contains '${query}'`,
      fields: "files(*)",
    });
    const files = res.data.files;
    // Retrieve all folders in the Google Drive account
    const allFolders = await getAllFolders(googleDriveInstance);
    // Map parent folder paths to each file
    const filesWithPath = files.map(file => {
      const filePath = getPathForFile(file, allFolders);
      const schema = cloneDeep(getMatchesSchema);
      schema.data = file;
      schema.id = file.id;
      schema.name = file.name;
      schema.client_modified = file.createdTime;
      schema.server_modified = file.modifiedTime;
      schema.rev = file.name;
      schema.size = parseInt(file.size, 10);
      schema.is_downloadable = file.shared;
      schema.content_hash = file.md5Checksum;
      schema.fileExtension = file.fileExtension;
      schema.path_lower = filePath.toLocaleLowerCase();
      schema.path_display = filePath;
      return schema;
    });
    return {
      matches: filesWithPath
    };
  }

  getAccount = async () => {
    const authClientObject = await this.auth.getClient();
    const googleDriveInstance = google.drive({ version: 'v3', auth: authClientObject });
    const res = await googleDriveInstance.about.get({
      fields: '*'
    });
    let data = get(res, 'data', {});
    data = omit(data, [
      'driveThemes',
      'teamDriveThemes',
      'importFormats',
      'exportFormats',
      'folderColorPalette'
    ]);

    const used = BigInt(get(data,'storageQuota.usage', 0));
    const allocated = BigInt(get(data,'storageQuota.limit', 0));

    // Structuring response with schema
    const schema = cloneDeep(getAccountSchema);
    schema.account_id = get(data,'user.permissionId');
    schema.kind = 'gdrive';
    schema.size = sizeRange(bytesToGB(allocated));
    schema.name.given = get(data,'user.displayName');
    schema.name.surname = get(data,'user.displayName');
    schema.name.familiar = get(data,'user.displayName');
    schema.name.display = get(data,'user.displayName');
    schema.name.abbreviated = get(data,'user.displayName', '').slice(0,2).toLocaleUpperCase();
    schema.email = get(data,'user.emailAddress');
    schema.email_verified = true;
    schema.disabled = false;
    schema.referral_link = '';
    schema.is_paired = false;

    // Set default
    // schema.account_type = get(data,'account_type');
    // schema.root_info = get(data,'root_info');

    schema.storage.used = used;
    schema.storage.allocation.allocated = allocated;
    schema.allocated = allocated;
    schema.used = used;
    schema.storageInGB.allocated = bytesToGB(allocated);
    schema.storageInGB.used = bytesToGB(used);

    return schema;
  }
};

module.exports = {
  GDrive,
  GSheet
};
