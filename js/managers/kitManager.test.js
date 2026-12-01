import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs-extra';
import path from 'path';
import os from 'os';
import { listKits, getKit, runKit } from './kitManager.js';

describe('kitManager', () => {
  let kitsDir;

  beforeEach(async () => {
    kitsDir = await fs.mkdtemp(path.join(os.tmpdir(), 'knack-kits-'));
    process.env.KNACK_KITS_DIR = kitsDir;
    await fs.writeFile(
      path.join(kitsDir, 'demo.yml'),
      `name: demo
description: Test kit
steps:
  - label: noop
    type: dashboard
    action: refresh
    fetch: false
`,
    );
  });

  afterEach(async () => {
    delete process.env.KNACK_KITS_DIR;
    await fs.remove(kitsDir);
  });

  it('lists and loads kit definitions', async () => {
    const kits = await listKits();
    expect(kits.map((k) => k.name)).toEqual(['demo']);
    const kit = await getKit('demo');
    expect(kit.steps).toHaveLength(1);
    expect(kit.description).toBe('Test kit');
  });

  it('dry-run does not write kit run records', async () => {
    const result = await runKit('demo', { dryRun: true });
    expect(result.kit).toBe('demo');
    expect(result.steps[0].ok).toBe(true);
    expect(result.steps[0].outcome.dryRun).toBe(true);
  });
});