import os from 'os';
import si from 'systeminformation';

/**
 * System metrics snapshot for the dashboard.
 *
 * `collectSystemStats` gathers CPU, memory, disk, network, and OS info in one
 * pass. Network throughput is derived from rx_bytes/tx_bytes deltas between
 * calls so a single snapshot is never dependent on systeminformation's own
 * internal sampling. Every subsystem is individually guarded: a failure in one
 * (e.g. `fsSize` on an unusual mount) degrades that field without killing the
 * whole endpoint.
 */

let lastNetworkSample = null;

const safe = async (fn, fallback = null) => {
  try {
    return (await fn()) ?? fallback;
  } catch {
    return fallback;
  }
};

const now = () => Date.now();

const cpuStats = async () => {
  const [load, cpu] = await Promise.all([
    safe(() => si.currentLoad(), {}),
    safe(() => si.cpu(), {}),
  ]);
  const [load1, load5, load15] = os.loadavg();

  return {
    usagePct: Math.round((load.currentLoad ?? 0) * 10) / 10,
    cores: load.cpus?.length ?? cpu.cores ?? null,
    speed: cpu.speed ?? null,
    load1,
    load5,
    load15,
  };
};

const memoryStats = async () => {
  const mem = await safe(() => si.mem(), {});
  return {
    total: mem.total ?? 0,
    free: mem.free ?? 0,
    used: mem.used ?? 0,
    active: mem.active ?? 0,
    available: mem.available ?? 0,
    swapTotal: mem.swaptotal ?? 0,
    swapUsed: mem.swapused ?? 0,
  };
};

const diskStats = async () => {
  const mounts = await safe(() => si.fsSize(), []);
  return mounts
    .filter((mount) => typeof mount.size === 'number' && mount.size > 0)
    .map((mount) => ({
      mount: mount.mount,
      fs: mount.fs,
      type: mount.type,
      size: mount.size,
      used: mount.used ?? 0,
      available: mount.available ?? 0,
      usePct: Math.round((mount.use ?? 0) * 10) / 10,
    }));
};

const networkStats = async () => {
  const ifaces = await safe(() => si.networkStats(), []);
  const nowMs = now();
  const sample = ifaces
    .filter((iface) => iface.iface && iface.operstate === 'up')
    .map((iface) => ({
      iface: iface.iface,
      rxBytes: iface.rx_bytes ?? 0,
      txBytes: iface.tx_bytes ?? 0,
    }));

  const prev = lastNetworkSample;
  lastNetworkSample = { at: nowMs, ifaces: sample };

  if (!prev) {
    return sample.map((entry) => ({ iface: entry.iface, rxSec: 0, txSec: 0 }));
  }

  const elapsedSec = Math.max((nowMs - prev.at) / 1000, 0.001);
  return sample.map((entry) => {
    const previous = prev.ifaces.find((p) => p.iface === entry.iface);
    if (!previous) return { iface: entry.iface, rxSec: 0, txSec: 0 };
    return {
      iface: entry.iface,
      rxSec: Math.max(0, Math.round((entry.rxBytes - previous.rxBytes) / elapsedSec)),
      txSec: Math.max(0, Math.round((entry.txBytes - previous.txBytes) / elapsedSec)),
    };
  });
};

const systemInfo = async () => {
  const [info, time, processes] = await Promise.all([
    safe(() => si.osInfo(), {}),
    safe(() => si.time(), {}),
    safe(() => si.processes(), {}),
  ]);

  return {
    hostname: info.hostname ?? null,
    platform: info.platform ?? null,
    release: info.release ?? null,
    arch: info.arch ?? null,
    uptimeSec: time.uptime ?? info.uptime ?? null,
    processCount: processes.all ?? null,
  };
};

/**
 * Single-shot snapshot of system metrics.
 * @returns {Promise<object>}
 */
export const collectSystemStats = async () => {
  const [cpu, memory, disk, network, system] = await Promise.all([
    cpuStats(),
    memoryStats(),
    diskStats(),
    networkStats(),
    systemInfo(),
  ]);

  return {
    timestamp: now(),
    cpu,
    memory,
    disk,
    network,
    system,
  };
};
