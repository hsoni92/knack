import http from 'http';
import { execa } from 'execa';
import { collectGuideEntries } from './collect-commands.js';
import { buildGuidePage } from './guide-page.js';

async function openBrowser(url) {
  const platform = process.platform;
  try {
    if (platform === 'darwin') {
      await execa('open', [url]);
    } else if (platform === 'win32') {
      await execa('cmd', ['/c', 'start', '', url], { shell: true });
    } else {
      await execa('xdg-open', [url]);
    }
  } catch {
    console.log(`Open in your browser: ${url}`);
  }
}

/**
 * @param {{ port?: number, open?: boolean, host?: string }} [options]
 */
export async function runKnackGuide(options = {}) {
  const host = options.host ?? '127.0.0.1';
  const shouldOpen = options.open !== false;
  const entries = await collectGuideEntries();
  if (!entries.length) {
    throw new Error('No commands found in registrar tree.');
  }

  const html = await buildGuidePage(entries);

  const server = http.createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0];
    if (path === '/' || path === '/index.html') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(html);
      return;
    }
    if (path === '/api/entries') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(entries));
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  });

  const listenPort = Number(options.port) > 0 ? Number(options.port) : 0;

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(listenPort, host, resolve);
  });

  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to bind guide server');
  }

  const url = `http://${host}:${addr.port}/`;
  console.log(`Knack guide: ${url}`);
  console.log('Press Ctrl+C to stop the server.');

  if (shouldOpen) {
    await openBrowser(url);
  }

  await new Promise((resolve) => {
    const shutdown = () => {
      server.close(() => resolve());
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  });
}