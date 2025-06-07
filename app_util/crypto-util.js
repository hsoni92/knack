import crypto from 'crypto';

const SALT = Buffer.from('ThisIsMyFixedSalt', 'utf8');

export function encryptJSON(jsonObj, secretKey) {
  const key = crypto.pbkdf2Sync(secretKey, SALT, 100000, 32, 'sha256');
  const jsonStr = JSON.stringify(jsonObj);
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);

  let ciphertext = cipher.update(jsonStr, 'utf8', 'base64');
  ciphertext += cipher.final('base64');

  const hash = crypto.createHash('sha256').update(ciphertext).digest('hex');

  return {
    iv: iv.toString('base64'),
    ciphertext,
    hash,
  };
}

export function decryptJSON(encryptedData, secretKey) {
  const key = crypto.pbkdf2Sync(secretKey, SALT, 100000, 32, 'sha256');
  const { iv, ciphertext, hash } = encryptedData;

  const decipher = crypto.createDecipheriv('aes-256-cbc', key, Buffer.from(iv, 'base64'));
  let decryptedData = decipher.update(ciphertext, 'base64', 'utf8');
  decryptedData += decipher.final('utf8');

  const decryptedHash = crypto.createHash('sha256').update(ciphertext).digest('hex');
  if (decryptedHash !== hash) {
    throw new Error('Hash mismatch. The data may have been tampered with.');
  }

  return JSON.parse(decryptedData);
}