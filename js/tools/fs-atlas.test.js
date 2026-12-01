import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';
import {
  scanHighUsage,
  cleanupLargestFiles,
  MIN_SIZE_THRESHOLD,
  WARNING_SIZE_THRESHOLD,
  CRITICAL_SIZE_THRESHOLD,
} from './fs-atlas.js';

const KB = 1024;
const MB = KB * 1024;
const GB = MB * 1024;

const touchSparse = async (filePath, size) => {
  const handle = await fs.open(filePath, 'w');
  await handle.truncate(size);
  await handle.close();
};

describe('scanHighUsage', () => {
  let root;

  beforeAll(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'fs-atlas-test-'));

    // Critical: single 1.2 GB file (>= 1 GB).
    await fs.mkdir(path.join(root, 'big'));
    await touchSparse(path.join(root, 'big', 'payload.bin'), 1200 * MB);

    // Warning: two 300 MB files summing to 600 MB (>= 500 MB).
    await fs.mkdir(path.join(root, 'medium'));
    await touchSparse(path.join(root, 'medium', 'a.bin'), 300 * MB);
    await touchSparse(path.join(root, 'medium', 'b.bin'), 300 * MB);

    // Below the counting threshold (10 MB per node): not reported.
    await fs.mkdir(path.join(root, 'small'));
    await touchSparse(path.join(root, 'small', 'tiny.bin'), 5 * MB);

    // Default skip dir: a huge file here must be ignored.
    await fs.mkdir(path.join(root, 'node_modules'));
    await touchSparse(path.join(root, 'node_modules', 'huge.bin'), 2 * GB);
  });

  afterAll(async () => {
    await fs.rm(root, { recursive: true, force: true });
  });

  it('reports warning and critical tiers and skips default directories', async () => {
    const result = await scanHighUsage(root);

    expect(result.rootPath).toBe(root);
    expect(result.rootSize).toBeGreaterThanOrEqual(MIN_SIZE_THRESHOLD);
    expect(result.dirs.length).toBe(2);

    const critical = result.dirs.find((dir) => dir.tier === 'critical');
    expect(critical?.path).toBe(path.join(root, 'big'));
    expect(critical?.size).toBeGreaterThanOrEqual(CRITICAL_SIZE_THRESHOLD);
    expect(critical?.pctOfRoot).toBeGreaterThan(0);
    expect(critical?.breakdown.length).toBeGreaterThan(0);
    expect(critical?.breakdown[0].name).toBe('payload.bin');

    const warning = result.dirs.find((dir) => dir.tier === 'warning');
    expect(warning?.path).toBe(path.join(root, 'medium'));
    expect(warning?.size).toBeGreaterThanOrEqual(WARNING_SIZE_THRESHOLD);
    expect(warning?.size).toBeLessThan(CRITICAL_SIZE_THRESHOLD);

    // The small dir is below the threshold and node_modules is skipped.
    expect(result.dirs.some((dir) => dir.path.includes('small'))).toBe(false);
    expect(result.dirs.some((dir) => dir.path.includes('node_modules'))).toBe(false);
  });

  it('returns no dirs when nothing reaches the warning threshold', async () => {
    const empty = await fs.mkdtemp(path.join(os.tmpdir(), 'fs-atlas-quiet-'));
    try {
      await touchSparse(path.join(empty, 'file.bin'), 20 * MB);
      const result = await scanHighUsage(empty);
      expect(result.dirs).toEqual([]);
    } finally {
      await fs.rm(empty, { recursive: true, force: true });
    }
  });

  it('skips symlinks so link cycles cannot inflate sizes or hang', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'fs-atlas-symlink-'));
    try {
      const real = path.join(root, 'real');
      await fs.mkdir(real);
      await touchSparse(path.join(real, 'big.bin'), 2 * GB);
      // Symlink pointing back into the tree (a cycle if followed).
      await fs.symlink(root, path.join(root, 'loop'));
      // Symlink to the big dir from a sibling name.
      await fs.symlink(real, path.join(root, 'alias'));

      const result = await scanHighUsage(root);
      const totalSize = result.dirs.reduce((sum, dir) => sum + dir.size, 0);
      // The 2GB file is counted once through `real`, never through the links.
      expect(totalSize).toBe(2 * GB);
      expect(result.dirs.some((dir) => dir.path.includes('loop'))).toBe(false);
      expect(result.dirs.some((dir) => dir.path.includes('alias'))).toBe(false);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it('respects a wall-clock budget', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'fs-atlas-budget-'));
    try {
      const real = path.join(root, 'real');
      await fs.mkdir(real);
      await touchSparse(path.join(real, 'big.bin'), 2 * GB);

      const started = Date.now();
      const result = await scanHighUsage(root, { budgetMs: 250 });
      expect(Date.now() - started).toBeLessThan(5000);
      // A budgeted scan still reports the tier and marks itself as budgeted
      // only when it actually hit the cap.
      expect(result.budgeted).toBe(false);
      expect(result.dirs.some((dir) => dir.tier === 'critical')).toBe(true);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });
});

const exists = async (filePath) => {
  try {
    await fs.lstat(filePath);
    return true;
  } catch {
    return false;
  }
};

describe('cleanupLargestFiles', () => {
  it('deletes the largest files and leaves the rest', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'fs-atlas-cleanup-'));
    try {
      const big = path.join(root, 'big.bin');
      const mid = path.join(root, 'mid.bin');
      const small = path.join(root, 'small.bin');
      await touchSparse(big, 300);
      await touchSparse(mid, 200);
      await touchSparse(small, 100);

      const result = await cleanupLargestFiles(root, { limit: 2, yes: true });

      expect(result.cancelled).toBe(false);
      expect(result.deleted.map((file) => file.path)).toEqual([big, mid]);
      expect(result.freedBytes).toBe(500);
      expect(await exists(big)).toBe(false);
      expect(await exists(mid)).toBe(false);
      expect(await exists(small)).toBe(true);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it('does not delete when confirmation is declined', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'fs-atlas-cleanup-cancel-'));
    try {
      const big = path.join(root, 'big.bin');
      await touchSparse(big, 100);

      const result = await cleanupLargestFiles(root, {
        limit: 1,
        confirm: async () => false,
      });

      expect(result.cancelled).toBe(true);
      expect(result.deleted).toEqual([]);
      expect(await exists(big)).toBe(true);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it('skips default directories and does not follow symlinks', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'fs-atlas-cleanup-skip-'));
    const external = await fs.mkdtemp(path.join(os.tmpdir(), 'fs-atlas-cleanup-ext-'));
    try {
      const secret = path.join(external, 'secret.bin');
      const huge = path.join(root, 'node_modules', 'huge.bin');
      const big = path.join(root, 'big.bin');
      await touchSparse(secret, 1024 * 1024);
      await fs.mkdir(path.join(root, 'node_modules'));
      await touchSparse(huge, 512 * 1024);
      await touchSparse(big, 128);
      await fs.symlink(secret, path.join(root, 'link.bin'));

      const result = await cleanupLargestFiles(root, { limit: 1, yes: true });

      expect(result.deleted.map((file) => file.path)).toEqual([big]);
      expect(await exists(secret)).toBe(true);
      expect(await exists(huge)).toBe(true);
      expect(await exists(big)).toBe(false);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
      await fs.rm(external, { recursive: true, force: true });
    }
  });

  it('rejects a non-positive cleanup count', async () => {
    await expect(cleanupLargestFiles('.', { limit: 0, yes: true })).rejects.toThrow(/positive integer/);
  });
});
