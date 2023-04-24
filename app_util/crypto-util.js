const crypto = require('crypto');
const algorithm = 'aes-256-cbc';

// Function to encrypt the JSON object
export const encrypt = (json, key) => {
  const iv = crypto.randomBytes(16); // Generate a random initialization vector
  const cipher = crypto.createCipheriv(algorithm, key, iv);
  const encrypted = cipher.update(JSON.stringify(json));
  return Buffer.concat([encrypted, cipher.final(), iv]).toString('base64');
}

// Function to decrypt the encrypted text to get back the original JSON object
export const decrypt = (text,key) => {
  const input = Buffer.from(text, 'base64');
  const iv = input.slice(-16); // Get the initialization vector from the end of the buffer
  const encrypted = input.slice(0, -16); // Get the encrypted data without the initialization vector
  const decipher = crypto.createDecipheriv(algorithm, key, iv);
  const decrypted = decipher.update(encrypted);
  return JSON.parse(Buffer.concat([decrypted, decipher.final()]).toString());
};