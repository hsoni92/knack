import fs from 'fs';
import fse from 'fs-extra';
import { Transform, pipeline } from 'stream';
import sodium from 'libsodium-wrappers';

const ENCRYPTION_SUFFIX = '.knack.enc';

class FileCrypto {
  constructor() {
    this.MAGIC = Buffer.from('SOD1'); // file marker
    this.OPSLIMIT = 3;
    this.MEMLIMIT = 1 * 1024 * 1024 * 1024;
  }

  async deriveKey(passphrase, salt) {
    await sodium.ready;
    return sodium.crypto_pwhash(
      sodium.crypto_secretstream_xchacha20poly1305_KEYBYTES,
      passphrase,
      salt,
      this.OPSLIMIT,
      this.MEMLIMIT,
      sodium.crypto_pwhash_ALG_ARGON2ID13
    );
  }

  static SecretstreamEncrypt = class extends Transform {
    constructor(state) {
      super();
      this.state = state;
    }
    _transform(chunk, _enc, cb) {
      const out = sodium.crypto_secretstream_xchacha20poly1305_push(
        this.state, new Uint8Array(chunk), null,
        sodium.crypto_secretstream_xchacha20poly1305_TAG_MESSAGE
      );
      cb(null, Buffer.from(out));
    }
    _flush(cb) {
      const out = sodium.crypto_secretstream_xchacha20poly1305_push(
        this.state, new Uint8Array(0), null,
        sodium.crypto_secretstream_xchacha20poly1305_TAG_FINAL
      );
      this.push(Buffer.from(out));
      cb();
    }
  }

  static SecretstreamDecrypt = class extends Transform {
    constructor(state) {
      super();
      this.state = state;
    }
    _transform(chunk, _enc, cb) {
      try {
        const { message } =
          sodium.crypto_secretstream_xchacha20poly1305_pull(this.state, new Uint8Array(chunk), null);
        this.push(Buffer.from(message));
        cb();
      } catch (e) {
        cb(new Error('Decryption failed: authentication error or corrupted file.'));
      }
    }
  }

  async encryptFile(filepath, password) {
    if (!((await fse.stat(filepath)).isFile())) throw new Error(`${filepath} is not a file`);
    if (filepath.endsWith(ENCRYPTION_SUFFIX)) throw new Error(`${filepath} is already encrypted`);

    const outPath = `${filepath}${ENCRYPTION_SUFFIX}`;
    await sodium.ready;

    const salt = sodium.randombytes_buf(sodium.crypto_pwhash_SALTBYTES);
    const key = await this.deriveKey(password, salt);
    const { state, header } = sodium.crypto_secretstream_xchacha20poly1305_init_push(key);

    const out = fs.createWriteStream(outPath, { flags: 'wx' });
    out.write(Buffer.concat([this.MAGIC, Buffer.from(salt), Buffer.from(header)]));

    const enc = new FileCrypto.SecretstreamEncrypt(state);
    await new Promise((resolve, reject) => {
      pipeline(fs.createReadStream(filepath), enc, out, (err) => err ? reject(err) : resolve());
    });
  }

  async decryptFile(filepath, password) {
    if (!((await fse.stat(filepath)).isFile())) throw new Error(`${filepath} is not a file`);
    if (!filepath.endsWith(ENCRYPTION_SUFFIX)) throw new Error(`${filepath} was not encrypted as ${ENCRYPTION_SUFFIX}`);

    const outPath = `${filepath.replace(ENCRYPTION_SUFFIX, '')}`;
    await sodium.ready;

    const inp = fs.createReadStream(filepath);
    const need = 4 + sodium.crypto_pwhash_SALTBYTES + sodium.crypto_secretstream_xchacha20poly1305_HEADERBYTES;
    const headerBuf = await new Promise((resolve, reject) => {
      let chunks = [];
      let got = 0;
      inp.once('readable', function pull() {
        let chunk;
        while ((chunk = inp.read()) !== null) {
          chunks.push(chunk);
          got += chunk.length;
          if (got >= need) {
            inp.pause();
            resolve(Buffer.concat(chunks));
            return;
          }
        }
        inp.once('readable', pull);
      });
      inp.once('error', reject);
    });

    const magic = headerBuf.subarray(0, 4);
    if (!magic.equals(this.MAGIC)) throw new Error('Not a recognized encrypted file.');

    const saltStart = 4;
    const saltEnd = saltStart + sodium.crypto_pwhash_SALTBYTES;
    const hdrStart = saltEnd;
    const hdrEnd = hdrStart + sodium.crypto_secretstream_xchacha20poly1305_HEADERBYTES;

    const salt = headerBuf.subarray(saltStart, saltEnd);
    const ssHeader = headerBuf.subarray(hdrStart, hdrEnd);

    const key = await this.deriveKey(password, salt);
    const state = sodium.crypto_secretstream_xchacha20poly1305_init_pull(key, ssHeader);

    const leftover = headerBuf.subarray(hdrEnd);
    const out = fs.createWriteStream(outPath, { flags: 'wx' });
    const dec = new FileCrypto.SecretstreamDecrypt(state);

    await new Promise((resolve, reject) => {
      const passThrough = new Transform({ transform(chunk, _e, cb) { cb(null, chunk); } });
      passThrough.write(leftover);
      passThrough.end();

      pipeline(passThrough, dec, out, (err) => err ? reject(err) : resolve());
      inp.pipe(dec, { end: true });
    });
  }
}

export default FileCrypto;

/* Usage Example
  const crypto = new FileCrypto();
  await crypto.encryptFile(inPath, outPath);
  await crypto.decryptFile(inPath, outPath);
*/
