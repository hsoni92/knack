import fs from 'fs-extra';
import path from 'path';
import { parse as parseYaml } from 'yaml';
import { execa } from 'execa';
import { knackSpinner as ora } from '../ui/spinner.js';
import { paths } from '../common.js';
import { runTask } from './taskManager.js';
import { refreshDashboard, recordKitRun } from './dashboardManager.js';

const KNACK_CLI = path.join(paths.js, 'cli-middleware.js');

function kitsDir() {
  return process.env.KNACK_KITS_DIR ? path.resolve(process.env.KNACK_KITS_DIR) : paths.kits;
}

async function readKitFile(filePath) {
  const raw = await fs.readFile(filePath, 'utf8');
  const doc = parseYaml(raw);
  if (!doc || typeof doc !== 'object') {
    throw new Error(`Invalid kit file: ${filePath}`);
  }
  const name = String(doc.name ?? path.basename(filePath, path.extname(filePath))).trim();
  if (!name) {
    throw new Error(`Kit missing name in ${filePath}`);
  }
  const steps = Array.isArray(doc.steps) ? doc.steps : [];
  return {
    name,
    description: doc.description ? String(doc.description) : '',
    steps,
    file: filePath,
  };
}

export async function listKits() {
  const dir = kitsDir();
  if (!(await fs.pathExists(dir))) {
    return [];
  }
  const entries = await fs.readdir(dir);
  const kits = [];
  for (const entry of entries) {
    if (!/\.(ya?ml)$/i.test(entry)) continue;
    const file = path.join(dir, entry);
    try {
      kits.push(await readKitFile(file));
    } catch {
      /* skip broken kit */
    }
  }
  return kits.sort((a, b) => a.name.localeCompare(b.name));
}

export async function getKit(name) {
  const kits = await listKits();
  const found = kits.find((k) => k.name === name);
  if (!found) {
    throw new Error(`Kit not found: ${name}. Run: knack kit list`);
  }
  return found;
}

async function runKnackStep(args, { dryRun } = {}) {
  const argv = ['node', KNACK_CLI, ...(args ?? [])];
  if (dryRun) {
    return { dryRun: true, command: argv.join(' ') };
  }
  await execa('node', [KNACK_CLI, ...(args ?? [])], {
    cwd: paths.base,
    stdio: 'inherit',
    env: { ...process.env, RC_DIR: paths.base },
  });
  return { ok: true };
}

async function runTaskStep(step, { dryRun } = {}) {
  const task = step.task;
  if (!task) throw new Error('task step requires "task"');
  if (dryRun) {
    return {
      dryRun: true,
      command: `knack task run ${task}${step.args?.length ? ` -- ${step.args.join(' ')}` : ''}`,
    };
  }
  await runTask({
    name: task,
    taskfile: step.taskfile,
    args: step.args ?? [],
    stdio: 'inherit',
  });
  return { ok: true };
}

async function runShellStep(step, { dryRun } = {}) {
  const cmd = step.run;
  if (!cmd) throw new Error('shell step requires "run"');
  if (dryRun) {
    return { dryRun: true, command: cmd };
  }
  const cwd = step.cwd ? path.resolve(paths.base, step.cwd) : paths.base;
  await execa(cmd, {
    shell: true,
    cwd,
    stdio: 'inherit',
    env: { ...process.env, RC_DIR: paths.base },
  });
  return { ok: true };
}

async function runDashboardStep(step, { dryRun } = {}) {
  const action = step.action || 'refresh';
  if (action !== 'refresh') {
    throw new Error(`Unknown dashboard action: ${action}`);
  }
  if (dryRun) {
    return {
      dryRun: true,
      command: `dashboard refresh${step.fetch ? ' --fetch' : ''}`,
    };
  }
  const snapshot = await refreshDashboard({
    fetch: Boolean(step.fetch),
    checkInternet: step.checkInternet !== false,
  });
  return { ok: true, generatedAt: snapshot.generatedAt };
}

async function runStep(step, options) {
  const type = step.type || 'knack';
  switch (type) {
    case 'knack':
      return runKnackStep(step.args, options);
    case 'task':
      return runTaskStep(step, options);
    case 'shell':
      return runShellStep(step, options);
    case 'dashboard':
      return runDashboardStep(step, options);
    default:
      throw new Error(`Unknown kit step type: ${type}`);
  }
}

export async function runKit(name, { dryRun = false } = {}) {
  const kit = await getKit(name);
  const results = [];
  let failedStep = null;

  for (let i = 0; i < kit.steps.length; i += 1) {
    const step = kit.steps[i];
    const label = step.label || `${step.type || 'knack'} ${i + 1}`;
    const spinner = dryRun ? null : ora(label).start();

    try {
      const outcome = await runStep(step, { dryRun });
      results.push({ label, type: step.type, ok: true, outcome });
      spinner?.succeed(label);
    } catch (err) {
      const message = err.message || String(err);
      results.push({ label, type: step.type, ok: false, error: message });
      failedStep = label;
      spinner?.fail(`${label}: ${message}`);
      if (!step.continueOnError) {
        const summary = { success: false, kit: kit.name, steps: results, failedStep };
        if (!dryRun) await recordKitRun(kit.name, summary);
        throw new Error(`Kit "${kit.name}" failed at step "${label}": ${message}`);
      }
    }
  }

  const summary = { success: !failedStep, kit: kit.name, steps: results, failedStep };
  if (!dryRun) await recordKitRun(kit.name, summary);
  return summary;
}