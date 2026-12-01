import fs from 'fs-extra';
import path from 'path';
import os from 'os';
import { confirm } from '@inquirer/prompts';
import { fonts, paths } from '../common.js';
import { getKnackShimPath } from './knackShim.js';

const SHELL_BLOCK_START = 'Knack CLI (dual-mode';

/** Remove the installer-injected knack() block from a shell RC file body. */
export function stripKnackShellBlock(content) {
  const lines = content.split(/\r?\n/);
  const out = [];
  let changed = false;
  let i = 0;

  while (i < lines.length) {
    if (lines[i].includes(SHELL_BLOCK_START)) {
      changed = true;
      let j = i + 1;
      let sawKnackFn = false;
      for (; j < lines.length; j++) {
        const line = lines[j];
        if (/function\s+knack\s*\(/.test(line) || /^\s*knack\s*\(\)\s*\{/.test(line)) {
          sawKnackFn = true;
        }
        if (sawKnackFn && line.trim() === '# ----------') {
          j++;
          break;
        }
      }
      if (j >= lines.length) {
        for (let k = i + 1; k < lines.length; k++) {
          if (lines[k].trim() === '# ----------') {
            j = k + 1;
            break;
          }
        }
      }
      i = j;
      while (i < lines.length && lines[i].trim() === '') {
        i++;
      }
      continue;
    }
    out.push(lines[i]);
    i++;
  }

  const joined = out.join('\n');
  const normalized = joined.replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '');
  const tail = content.endsWith('\n') ? '\n' : '';
  return { content: normalized + tail, changed };
}

async function stripShellRcFiles(home = os.homedir()) {
  const rcNames = ['.zshrc', '.bashrc'];
  const updated = [];

  for (const name of rcNames) {
    const rcPath = path.join(home, name);
    if (!(await fs.pathExists(rcPath))) {
      continue;
    }
    const raw = await fs.readFile(rcPath, 'utf8');
    const { content, changed } = stripKnackShellBlock(raw);
    if (!changed) {
      continue;
    }
    await fs.writeFile(rcPath, content, 'utf8');
    updated.push(rcPath);
  }

  return updated;
}

async function removeShimIfKnack() {
  const shimPath = getKnackShimPath();
  if (!(await fs.pathExists(shimPath))) {
    return null;
  }
  try {
    const body = await fs.readFile(shimPath, 'utf8');
    if (!body.includes('cli-middleware.js')) {
      return null;
    }
  } catch {
    return null;
  }
  await fs.remove(shimPath);
  return shimPath;
}

/**
 * Remove local Knack install, PATH shim, and shell RC inject.
 * Does not delete the remote knack-appliance backup repo.
 */
export async function runUninstall({ yes = false, installDir = paths.base, home = os.homedir() } = {}) {
  const target = path.resolve(installDir);

  console.log('');
  console.log(fonts.text('Knack uninstall', 'CYAN'));
  console.log('');
  console.log('This will remove:');
  console.log(`  • Install directory: ${target}`);
  console.log(`  • knack() block in ~/.zshrc and/or ~/.bashrc (if present)`);
  console.log(`  • PATH shim: ${getKnackShimPath()} (if it is a Knack shim)`);
  console.log('');
  console.log(
    fonts.text('Your private knack-appliance GitHub repo and backups are not deleted.', 'YELLOW'),
  );
  console.log('');

  if (!yes) {
    const ok = await confirm({
      message: 'Uninstall Knack from this machine?',
      default: false,
    });
    if (!ok) {
      console.log('Uninstall cancelled.');
      return { cancelled: true };
    }
  }

  const shimRemoved = await removeShimIfKnack();
  const rcUpdated = await stripShellRcFiles(home);

  if (await fs.pathExists(target)) {
    await fs.remove(target);
  }

  console.log('');
  console.log(fonts.text('Knack uninstalled.', 'GREEN'));
  if (shimRemoved) {
    console.log(`  Removed shim: ${shimRemoved}`);
  }
  for (const rc of rcUpdated) {
    console.log(`  Updated: ${rc}`);
  }
  if (rcUpdated.length === 0) {
    console.log('  No knack() block found in ~/.zshrc or ~/.bashrc.');
  }
  console.log('');
  console.log('Open a new terminal or run: source ~/.zshrc  (or source ~/.bashrc)');
  console.log('');

  return { cancelled: false, installDir: target, shimRemoved, rcUpdated };
}