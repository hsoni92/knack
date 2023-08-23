const { Client } = require('ssh2');

function sshExec(ip, username, password, commands) {
  return new Promise((resolve, reject) => {
    const conn = new Client();
    const output = [];

    conn.on('ready', () => {
      conn.exec(commands, (err, stream) => {
        if (err) reject(err);

        stream
          .on('close', (code, signal) => {
            conn.end();
            resolve(output.join(''));
          })
          .on('data', (data) => {
            output.push(data.toString());
          })
          .stderr.on('data', (data) => {
            console.error(`STDERR: ${data}`);
            reject(data.toString());
          });
      });
    }).connect({
      host: ip,
      port: 22,
      username: username,
      password: password,
    });
  });
}

// Usage example:
const ip = process.argv[2];
console.log(`IP address: ${ip}`);
const username = 'nutanix';
const password = 'nutanix/4u';
const commands = 'ncli -v';

sshExec(ip, username, password, commands)
  .then((output) => {
    console.log('Output:', output);
  })
  .catch((error) => {
    console.error('Error:', error);
  });
