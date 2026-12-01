import path from 'path';
import fs from 'fs-extra';
import { paths, sensitiveFields } from '../common.js';
import { encrypt, decrypt } from './encryption.js';

/**
 * Decrypts sensitive fields in a single item. decrypt() handles enc- prefix
 * and returns values unchanged if not encrypted.
 * @param {Object} item - The item to decrypt
 * @param {string} dbFile - DB filename from jsonDatabases (e.g. 'git_credentials.json')
 * @returns {Object} Item with sensitive fields decrypted
 */
export function decryptItem(item, dbFile) {
  const fields = sensitiveFields[dbFile];
  if (!fields || !item) return item;
  const result = { ...item };
  for (const field of fields) {
    if (field in result && result[field] != null) {
      result[field] = decrypt(result[field]);
    }
  }
  return result;
}

/**
 * Encrypts sensitive fields in a single item. encrypt() skips values already
 * prefixed with "enc-".
 * @param {Object} item - The item to encrypt
 * @param {string} dbFile - DB filename from jsonDatabases
 * @returns {Object} Item with sensitive fields encrypted
 */
export function encryptItem(item, dbFile) {
  const fields = sensitiveFields[dbFile];
  if (!fields || !item) return item;
  const result = { ...item };
  for (const field of fields) {
    if (field in result && result[field] != null) {
      result[field] = encrypt(result[field]);
    }
  }
  return result;
}

/**
 * Decrypts sensitive fields in an array of items.
 * @param {Array} items - Items to decrypt
 * @param {string} dbFile - DB filename from jsonDatabases
 * @returns {Array} Items with sensitive fields decrypted
 */
export function decryptItems(items, dbFile) {
  const fields = sensitiveFields[dbFile];
  if (!fields || !Array.isArray(items)) return items;
  return items.map(item => decryptItem(item, dbFile));
}

/**
 * @param {(value: string) => string} transformFn - encrypt or decrypt
 */
function _runDatabaseOperation(transformFn) {
  for (const [dbFile, fields] of Object.entries(sensitiveFields)) {
    const filePath = path.join(paths.jsondb, dbFile);
    if (!fs.existsSync(filePath)) continue;

    const data = fs.readJsonSync(filePath);
    const items = data.items || [];

    let modified = false;
    for (const item of items) {
      for (const field of fields) {
        if (field in item && item[field] != null) {
          const value = item[field];
          const transformed = transformFn(value);
          if (transformed !== value) {
            item[field] = transformed;
            modified = true;
          }
        }
      }
    }

    if (modified) {
      fs.writeJsonSync(filePath, data, { spaces: 2 });
    }
  }
}

/**
 * Encrypts sensitive fields in all JSON databases.
 * Safe to run multiple times: encrypt() skips values already prefixed with "enc-",
 * so running protectDatabases twice will never double-encrypt.
 */
export function protectDatabases() {
  _runDatabaseOperation(encrypt);
}

/**
 * Decrypts sensitive fields in all JSON databases.
 * Safe to run multiple times: decrypt() returns values unchanged if they don't
 * start with "enc-", so running unprotectDatabases twice will never double-decrypt.
 */
export function unprotectDatabases() {
  _runDatabaseOperation(decrypt);
}
