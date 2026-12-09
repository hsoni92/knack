import { describe, it, expect } from 'vitest';
import { formatSyncStatusPanel } from './knack-cli-panel.js';

describe('formatSyncStatusPanel', () => {
  it('renders the verdict and remote history as a string panel', () => {
    const out = formatSyncStatusPanel({
      account: { username: 'me', repo: 'git@github.com:me/knack-appliance.git', machine: 'laptop' },
      credentials: { backupToken: true, encryptionKey: true },
      paths: { installDir: '/k', filesystem: '/k/filesystem', syncState: '/k/sync-state.json' },
      lastSync: { baseCommit: 'abcdef1234567', syncedAt: '2026-12-09T09:00:00Z', machine: 'laptop' },
      filesystem: { state: 'clean' },
      autoSync: { enabled: true, intervalMinutes: 10, lastCheckAt: null },
      remote: { history: [{ hash: 'abcdef1234567', date: '2026-12-09T09:00:00Z', host: 'laptop' }], error: null },
      action: 'pull',
      verdict: 'Pulled newer appliance backup from desktop.',
    }, { noColor: true });

    expect(typeof out).toBe('string');
    expect(out).toContain('Appliance sync');
    expect(out).toContain('Pulled newer appliance backup from desktop.');
    expect(out).toContain('◀ this machine');
  });
});
