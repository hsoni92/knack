import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import { paths, statusRender } from '../common.js';
import JSONDB from '../database/jsondb.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKER = path.join(__dirname, 'index.js');
const NAMESPACE_TUNNEL = 'knack-tunnel';

function pidAlive(pid) {
  if (pid == null) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/**
 * Wait until the tunnel URL serves the local service. Cloudflared emits the
 * URL before DNS/edge are fully provisioned. Fresh trycloudflare hostnames can
 * be NXDOMAIN for a short window, and probing them too early makes local
 * resolvers negative-cache the failure. To avoid arming that cache we sleep
 * through the provisioning window before the first probe, then poll HTTP
 * until the edge serves 2xx/3xx. Returns true once the URL is reachable,
 * false on timeout.
 */
async function waitForTunnelReady(url, timeoutMs = 120_000, initialDelayMs = 20_000) {
  if (initialDelayMs > 0) {
    await new Promise((r) => setTimeout(r, initialDelayMs));
  }

  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { method: 'GET', redirect: 'manual' });
      if (res.status >= 200 && res.status < 400) return true;
    } catch {
      /* network blip — keep polling */
    }
    await new Promise((r) => setTimeout(r, 2_000));
  }
  return false;
}

function normalizeTunnelId(portOrId) {
  const raw = String(portOrId ?? '').trim();
  if (!raw) return '';
  if (raw.startsWith('tunnel-')) return raw;
  const numPort = Number(raw);
  if (!Number.isFinite(numPort)) return '';
  return `tunnel-${numPort}`;
}

export default class Tunnel {
  constructor() {
    this.tunneldb = new JSONDB(path.join(paths.filesystem, 'tunnel/tunnel.json'));
  }

  stop = async (portOrId) => {
    const id = normalizeTunnelId(portOrId);
    if (!id) return { success: false, message: 'Invalid tunnel id/port' };
    const row = await this.tunneldb.getBy({ id });
    if (!row) {
      return { success: false, message: 'Process not found' };
    }
    if (pidAlive(row.pid)) {
      try {
        process.kill(row.pid, 'SIGTERM');
      } catch {
        /* ignore */
      }
    }
    await this.tunneldb.delete({ id });
    return { success: true };
  };

  delete = async (portOrId) => {
    const id = normalizeTunnelId(portOrId);
    if (!id) return { success: false, message: 'Invalid tunnel id/port' };

    const stopped = await this.stop(id);
    if (!stopped.success && stopped.message !== 'Process not found') {
      return stopped;
    }

    await this.tunneldb.delete({ id });
    return { success: true };
  };

  start = async (port) => {
    const numPort = Number(port);
    const id = `tunnel-${numPort}`;
    const existing = await this.tunneldb.getBy({ id });
    if (existing && pidAlive(existing.pid)) {
      const details = (await this.list()).find((item) => item.local_port === numPort);
      return {
        success: false,
        message: `Tunnel already open on port ${port}`,
        details,
      };
    }
    if (existing && !pidAlive(existing.pid)) {
      await this.tunneldb.delete({ id });
    }

    const now = new Date().toISOString();
    await this.tunneldb.add({
      id,
      name: id,
      local_port: numPort,
      url: '',
      password: '',
      createdAt: now,
      updatedAt: now,
    });

    const child = spawn(process.execPath, [WORKER, String(numPort)], {
      detached: true,
      stdio: 'ignore',
      cwd: __dirname,
    });
    await this.tunneldb.update({ id }, { pid: child.pid, updatedAt: new Date().toISOString() });
    child.unref();

    const deadline = Date.now() + 120000;
    let url = '';
    while (Date.now() < deadline) {
      const row = await this.tunneldb.getBy({ id });
      if (row?.url) {
        url = row.url;
        break;
      }
      if (!pidAlive(child.pid)) {
        await this.tunneldb.delete({ id });
        return { success: false, message: 'Tunnel process exited before URL was assigned' };
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    if (!url) {
      try {
        process.kill(child.pid, 'SIGTERM');
      } catch {
        /* ignore */
      }
      await this.tunneldb.delete({ id });
      return { success: false, message: 'Timed out waiting for tunnel URL' };
    }

    // The cloudflared 'url' event fires before the edge is fully reachable and
    // the hostname is in DNS. Wait until the URL actually serves the local
    // service before declaring success.
    const ready = await waitForTunnelReady(url, 120_000);
    if (!ready) {
      try {
        process.kill(child.pid, 'SIGTERM');
      } catch {
        /* ignore */
      }
      await this.tunneldb.delete({ id });
      return {
        success: false,
        message: 'Tunnel URL assigned but edge was not reachable in time',
      };
    }

    const details = (await this.list()).find((item) => item.local_port === numPort);
    return { success: true, details };
  };

  list = async (formatted = false) => {
    const dbEntries = await this.tunneldb.getAll();
    const items = dbEntries
      .filter((db) => db.id?.startsWith('tunnel-'))
      .map((dbEntry) => {
        const online = pidAlive(dbEntry.pid);
        return {
          ...dbEntry,
          name: dbEntry.id,
          pm2_env: {
            status: online ? 'online' : 'offline',
            namespace: NAMESPACE_TUNNEL,
          },
        };
      });

    if (!formatted) return items;

    const data = [];
    data.push({ PID: '', Tunnel: '', Port: '', URL: '', Password: '' });
    for (let i = 0; i < items.length; i++) {
      data.push({
        PID: items[i].pid,
        Tunnel: `${statusRender(items[i].pm2_env.status === 'online')} ${items[i].name}`,
        Port: items[i].local_port,
        URL: items[i].url,
        Password: items[i].password ?? '',
      });
    }
    return data;
  };
}
