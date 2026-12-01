import path from 'path';
import { Tunnel } from 'cloudflared';
import JSONDB from '../database/jsondb.js';
import { paths } from '../common.js';

const tunneldb = new JSONDB(path.join(paths.filesystem, 'tunnel/tunnel.json'));

const port = Number(process.argv[2] || 3000);
const id = `tunnel-${port}`;
const localUrl = `http://127.0.0.1:${port}`;

let tunnelInst = null;
let assignedUrl = null;

function shutdown() {
  if (tunnelInst) {
    tunnelInst.stop();
    tunnelInst = null;
  }
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

tunnelInst = Tunnel.quick(localUrl);

tunnelInst.on('url', (url) => {
  assignedUrl = url;
  tunneldb
    .update({ id }, { url, updatedAt: new Date().toISOString() })
    .catch((err) => console.error('Tunnel DB update failed:', err));
});

tunnelInst.on('error', (err) => {
  console.error(err);
  process.exit(1);
});

tunnelInst.on('exit', (code, signal) => {
  if (!assignedUrl) {
    process.exit(code ?? 1);
  }
});
