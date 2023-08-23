const crypto = require('crypto');
module.exports = {
  encryptJSON: (jsonObj, secretKey) => {
    const salt = Buffer.from('ThisIsMyFixedSalt', 'utf8');
    const key = crypto.pbkdf2Sync(secretKey, salt, 100000, 32, 'sha256');
    const jsonStr = JSON.stringify(jsonObj);
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let ciphertext = cipher.update(jsonStr, 'utf8', 'base64');
    ciphertext += cipher.final('base64');
    const hash = crypto.createHash('sha256').update(ciphertext).digest('hex');
    const encryptedData = {
      iv: iv.toString('base64'),
      ciphertext,
      hash,
    };
    return encryptedData;
  },
  decryptJSON: (encryptedData, secretKey) => {
    const salt = Buffer.from('ThisIsMyFixedSalt', 'utf8');
    const key = crypto.pbkdf2Sync(secretKey, salt, 100000, 32, 'sha256');
    const { iv, ciphertext, hash } = encryptedData;
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, Buffer.from(iv, 'base64'));
    let decryptedData = decipher.update(ciphertext, 'base64', 'utf8');
    decryptedData += decipher.final('utf8');
    const decryptedHash = crypto.createHash('sha256').update(ciphertext).digest('hex');
    if (decryptedHash !== hash) {
      throw new Error('Hash mismatch. The data may have been tampered with.');
    }
    const jsonObj = JSON.parse(decryptedData);
    return jsonObj;
  }
}


// // Example usage
// const secretKey = crypto.randomBytes(32); // Generate a 32-byte key
// const jsonData = {
//   "name": "app_util",
//   "version": "1.0.0",
//   "lockfileVersion": 2,
//   "requires": true
// };  // JSON object to encrypt

// const encryptedData = encryptJSON(jsonData, secretKey);
// console.log('Encrypted data:', encryptedData);

// const decryptedJSON = decryptJSON(encryptedData, secretKey);
