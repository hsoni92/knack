import ssh2 from 'ssh2';

const { Client, utils: sshUtils } = ssh2;

const CONNECT_TIMEOUT_MS = 15000;
const KEY_COMMENT = 'knack';

// Appends the public key (read from stdin) to authorized_keys, idempotently.
const INSTALL_PUBLIC_KEY_COMMAND = [
  'read -r KEY',
  'umask 077',
  'mkdir -p ~/.ssh',
  'chmod 700 ~/.ssh',
  'touch ~/.ssh/authorized_keys',
  'chmod 600 ~/.ssh/authorized_keys',
  '(grep -qxF -- "$KEY" ~/.ssh/authorized_keys || printf \'%s\\n\' "$KEY" >> ~/.ssh/authorized_keys)',
].join(' && ');

const connect = (connectionConfig) => new Promise((resolve, reject) => {
  const conn = new Client();
  conn
    .on('ready', () => resolve(conn))
    .on('error', (err) => reject(err))
    .connect({ ...connectionConfig, readyTimeout: CONNECT_TIMEOUT_MS });
});

const execCommand = (conn, command, stdinData) => new Promise((resolve, reject) => {
  conn.exec(command, (err, stream) => {
    if (err) return reject(err);

    let stderr = '';
    let exitCode = null;
    stream.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    // Consume stdout too; the channel does not emit 'close' while its output is unread.
    stream.on('data', () => {});
    stream.on('exit', (code) => { exitCode = code; });
    stream.on('close', () => {
      if (exitCode === 0) return resolve();
      reject(new Error(`Remote command failed (exit ${exitCode})${stderr ? `: ${stderr.trim()}` : ''}`));
    });

    if (stdinData !== undefined) {
      stream.end(stdinData);
    } else {
      stream.end();
    }
  });
});

/**
 * Generates a new ed25519 key pair, installs its public key on the remote host
 * using password authentication, and verifies that key-based login works.
 *
 * @returns {Promise<{ privateKey: string, publicKey: string }>} OpenSSH-formatted keys.
 */
export async function provisionSshKeyWithPassword({ host, username, password, port = 22 }) {
  if (!host || !username || !password) {
    throw new Error('host, username and password are required to provision an SSH key.');
  }

  const { private: privateKey, public: publicKey } = sshUtils.generateKeyPairSync('ed25519', {
    comment: KEY_COMMENT,
  });

  const passwordConn = await connect({ host, port, username, password });
  try {
    await execCommand(passwordConn, INSTALL_PUBLIC_KEY_COMMAND, `${publicKey.trim()}\n`);
  } finally {
    passwordConn.end();
  }

  let keyConn;
  try {
    keyConn = await connect({ host, port, username, privateKey });
  } catch (err) {
    throw new Error(`Public key was installed on ${host} but key-based login failed: ${err.message}`);
  }
  try {
    await execCommand(keyConn, 'true');
  } finally {
    keyConn.end();
  }

  return { privateKey, publicKey };
}
