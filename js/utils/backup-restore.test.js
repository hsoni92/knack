import { describe, it, expect } from 'vitest';
import { assertBackupBasedOnRemote, BackupConflictError } from './backup-restore.js';

const base = { repo: 'git@github.com:me/knack-appliance.git', username: 'me' };
const remote = { hash: 'abc123', date: '2026-12-01T10:00:00Z', author: 'me', host: 'laptop' };
const synced = { ...base, baseCommit: 'abc123' };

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
