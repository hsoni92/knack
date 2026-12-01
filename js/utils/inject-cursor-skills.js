import path from 'path';
import os from 'os';
import fs from 'fs-extra';
import { paths } from '../common.js';

/**
 * Mirror filesystem/datastore/cursor-skills into ~/.cursor/skills:
 * copy every source skill dir and remove destination dirs that are no longer in source.
 */
export async function injectCursorSkills({
  sourceDir = path.join(paths.filesystem, 'datastore', 'cursor-skills'),
  destDir = path.join(os.homedir(), '.cursor', 'skills'),
} = {}) {
  if (!(await fs.pathExists(sourceDir))) {
    throw new Error(`source not found: ${sourceDir}`);
  }

  const entries = await fs.readdir(sourceDir, { withFileTypes: true });
  const skillDirs = entries.filter((entry) => entry.isDirectory());
  if (skillDirs.length === 0) {
    throw new Error(`no skill directories in ${sourceDir}`);
  }

  const sourceNames = new Set(skillDirs.map((entry) => entry.name));

  await fs.ensureDir(destDir);

  const removed = [];
  const destEntries = await fs.readdir(destDir, { withFileTypes: true });
  for (const entry of destEntries) {
    if (!entry.isDirectory() || sourceNames.has(entry.name)) {
      continue;
    }
    await fs.remove(path.join(destDir, entry.name));
    removed.push(entry.name);
  }

  const injected = [];
  for (const entry of skillDirs) {
    const from = path.join(sourceDir, entry.name);
    const to = path.join(destDir, entry.name);
    await fs.remove(to);
    await fs.copy(from, to);
    injected.push(entry.name);
  }

  return { destDir, injected, removed };
}
