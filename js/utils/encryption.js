import crypto from 'crypto';
import { envJson } from '../common.js';

const ENC_PREFIX = 'enc-';
const IV_LENGTH = 12; // 96 bits for GCM
const AUTH_TAG_LENGTH = 16;

export function getEncryptionKey() {
  const key = envJson.BACKUP_ENC_KEY;
  if (!key) throw new Error('BACKUP_ENC_KEY is required');
  return crypto.createHash('sha256').update(key).digest();
}

/**
 * Encrypts a string using AES-256-GCM.
 * If the string already starts with "enc-", returns it unchanged (avoids double encryption).
 * @param {string} plaintext - The string to encrypt
 * @returns {string} "enc-" + base64(iv + authTag + ciphertext), or original string if already encrypted
 */
export function encrypt(plaintext) {
  if (typeof plaintext !== 'string') return plaintext;
  if (plaintext.startsWith(ENC_PREFIX)) return plaintext;

  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv, { authTagLength: AUTH_TAG_LENGTH });

  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final()
  ]);
  const authTag = cipher.getAuthTag();

  const payload = Buffer.concat([iv, authTag, encrypted]);
  return ENC_PREFIX + payload.toString('base64');
}

/**
 * Decrypts a string encrypted with encrypt().
 * If the string does not start with "enc-", returns it unchanged.
 * @param {string} ciphertext - The encrypted string (with "enc-" prefix)
 * @returns {string} The decrypted plaintext, or original string if not encrypted
 */
export function decrypt(ciphertext) {
  if (typeof ciphertext !== 'string') return ciphertext;
  if (!ciphertext.startsWith(ENC_PREFIX)) return ciphertext;

  if (ciphertext.length === ENC_PREFIX.length) return ciphertext;

  const key = getEncryptionKey();
  const payload = Buffer.from(ciphertext.slice(ENC_PREFIX.length), 'base64');

  if (payload.length < IV_LENGTH + AUTH_TAG_LENGTH) {
    throw new Error('Invalid encrypted payload: too short');
  }

  const iv = payload.subarray(0, IV_LENGTH);
  const authTag = payload.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
  const encrypted = payload.subarray(IV_LENGTH + AUTH_TAG_LENGTH);

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv, { authTagLength: AUTH_TAG_LENGTH });
  decipher.setAuthTag(authTag);

  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}
