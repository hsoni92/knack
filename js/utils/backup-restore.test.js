import { describe, it, expect } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  assertBackupBasedOnRemote,
  BackupConflictError,
  decideSync,
  fingerprintFilesystem,
} from './backup-restore.js';

const base = { repo: 'git@github.com:me/knack-appliance.git', username: 'me' };
const remote = { hash: 'abc123', date: '2026-12-01T10:00:00Z', author: 'me', host: 'laptop' };
const synced = { ...base, baseCommit: 'abc123', fingerprint: 'fp' };

describe('decideSync', () => {
  it('pulls when remote moved and local matches the last sync', () => {
    const state = { ...synced, baseCommit: 'older' };
    expect(decideSync({ ...base, remote, state, localClean: true })).toBe('pull');
  });

  it('conflicts when remote moved and local has unsynced changes', () => {
    const state = { ...synced, baseCommit: 'older' };
    expect(decideSync({ ...base, remote, state, localClean: false })).toBe('conflict');
  });

  it('reports local-changes when remote is unchanged but local is dirty', () => {
    expect(decideSync({ ...base, remote, state: synced, localClean: false })).toBe('local-changes');
  });

  it('reports current when nothing changed', () => {
    expect(decideSync({ ...base, remote, state: synced, localClean: true })).toBe('current');
  });

  it('conflicts without a sync record for this repo and user', () => {
    expect(decideSync({ ...base, remote, state: null, localClean: true })).toBe('conflict');
    const otherRepo = { ...synced, repo: 'other' };
    expect(decideSync({ ...base, remote, state: otherRepo, localClean: true })).toBe('conflict');
  });
});

describe('fingerprintFilesystem', () => {
  it('changes when a file is added or modified, and is stable otherwise', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fp-test-'));
    try {
      fs.writeFileSync(path.join(dir, 'a.txt'), 'one');
      const first = await fingerprintFilesystem(dir);
      expect(await fingerprintFilesystem(dir)).toBe(first);
      fs.writeFileSync(path.join(dir, 'b.txt'), 'two');
      expect(await fingerprintFilesystem(dir)).not.toBe(first);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('assertBackupBasedOnRemote', () => {
  it('allows the first backup when no remote backup exists', () => {
    expect(() => assertBackupBasedOnRemote({ ...base, remote: null, state: null })).not.toThrow();
  });

  it('allows backup when this machine last synced with the current remote head', () => {
    expect(() => assertBackupBasedOnRemote({ ...base, remote, state: synced })).not.toThrow();
  });

  it('refuses when the remote moved past the recorded base (stale machine)', () => {
    const state = { ...synced, baseCommit: 'older' };
    expect(() => assertBackupBasedOnRemote({ ...base, remote, state })).toThrow(BackupConflictError);
  });

  it('refuses when the machine has no sync record but a remote backup exists', () => {
    expect(() => assertBackupBasedOnRemote({ ...base, remote, state: null })).toThrow(/no sync record/);
  });

  it('ignores a sync record written for a different repo or user', () => {
    const state = { ...synced, repo: 'other-repo' };
    expect(() => assertBackupBasedOnRemote({ ...base, remote, state })).toThrow(BackupConflictError);
  });

  it('allows an explicit force overwrite', () => {
    expect(() => assertBackupBasedOnRemote({ ...base, remote, state: null, force: true })).not.toThrow();
  });
});
