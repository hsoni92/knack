import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import { execa } from 'execa';
import { paths } from '../common.js';
import { ensureKnackShim } from '../utils/knackShim.js';

const DEFAULT_TASKFILE = 'Taskfile.yml';

/** Directory holding taskfile.dev Taskfiles. Overridable for tests via KNACK_TASKS_DIR. */
const tasksDir = () =>
  process.env.KNACK_TASKS_DIR
    ? path.resolve(process.env.KNACK_TASKS_DIR)
    : paths.tasks;

let cachedTaskBinary = null;

/**
 * Markers embedded in the go-task / taskfile.dev binary. Homebrew's
 * Taskwarrior formula also installs a `task` binary; it does not contain these.
 */
const TASKFILE_DEV_MARKERS = [Buffer.from('--taskfile'), Buffer.from('github.com/go-task/task')];

/** Install hint when no taskfile.dev binary can be resolved. */
export const TASK_BINARY_HINT =
  'The taskfile.dev Task CLI is not installed (PATH may only have Taskwarrior\'s `task`). ' +
  'Install with: brew install go-task   OR   curl -fsSL https://taskfile.dev/install.sh | sh. ' +
  'Knack prefers the `go-task` binary; override with KNACK_TASK_BIN=/path/to/go-task.';

/** Clear the cached binary path (tests / after install). */
export function resetTaskBinaryCache() {
  cachedTaskBinary = null;
}

const isExecutableFile = (filePath) => {
  try {
    fs.accessSync(filePath, fs.constants.X_OK);
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
};

/** Homebrew Taskwarrior lives under Cellar/task/; go-task under Cellar/go-task/. */
const isHomebrewTaskwarriorPath = (filePath) => {
  const normalized = path.normalize(filePath).replaceAll('\\', '/');
  return /\/Cellar\/task\//.test(normalized);
};

/**
 * True when `filePath` is the taskfile.dev Task CLI (not Taskwarrior).
 * Uses path heuristics plus embedded binary markers — never executes the candidate.
 */
export function isTaskfileDevBinary(filePath) {
  if (!filePath || !isExecutableFile(filePath)) return false;
  if (isHomebrewTaskwarriorPath(filePath)) return false;
  let data;
  try {
    data = fs.readFileSync(filePath);
  } catch {
    return false;
  }
  return TASKFILE_DEV_MARKERS.some((marker) => data.includes(marker));
}

const resolveExistingPath = (candidate) => {
  if (!candidate) return null;
  if (path.isAbsolute(candidate) || candidate.includes(path.sep) || candidate.includes('/')) {
    const abs = path.resolve(candidate);
    return isExecutableFile(abs) ? abs : null;
  }
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    if (!dir) continue;
    const abs = path.join(dir, candidate);
    if (isExecutableFile(abs)) return abs;
  }
  return null;
};

const pathEntriesNamed = (name) => {
  const out = [];
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    if (!dir) continue;
    out.push(path.join(dir, name));
  }
  return out;
};

const wellKnownTaskfileDevPaths = () => {
  const home = os.homedir();
  return [
    path.join(home, '.local', 'bin', 'go-task'),
    '/opt/homebrew/bin/go-task',
    '/usr/local/bin/go-task',
    path.join(home, '.local', 'bin', 'task'),
    '/opt/homebrew/bin/task',
    '/usr/local/bin/task',
  ];
};

/**
 * Locate a verified taskfile.dev binary. Prefers `go-task` (Homebrew name)
 * over `task` so Taskwarrior never wins a PATH collision.
 */
export function findTaskfileDevBinary() {
  const seen = new Set();
  const consider = (candidate) => {
    if (!candidate || seen.has(candidate)) return null;
    seen.add(candidate);
    return isTaskfileDevBinary(candidate) ? candidate : null;
  };

  for (const candidate of pathEntriesNamed('go-task')) {
    const hit = consider(candidate);
    if (hit) return hit;
  }
  for (const candidate of wellKnownTaskfileDevPaths().filter((p) => path.basename(p) === 'go-task')) {
    const hit = consider(candidate);
    if (hit) return hit;
  }
  for (const candidate of pathEntriesNamed('task')) {
    const hit = consider(candidate);
    if (hit) return hit;
  }
  for (const candidate of wellKnownTaskfileDevPaths().filter((p) => path.basename(p) === 'task')) {
    const hit = consider(candidate);
    if (hit) return hit;
  }
  return null;
}

/**
 * Resolve the taskfile.dev Task binary only (never Taskwarrior).
 * Honors `KNACK_TASK_BIN` when it points at a verified go-task binary.
 */
export function resolveTaskBinary() {
  if (cachedTaskBinary) return cachedTaskBinary;

  const override = String(process.env.KNACK_TASK_BIN ?? '').trim();
  if (override) {
    const resolved = resolveExistingPath(override);
    if (!resolved || !isTaskfileDevBinary(resolved)) {
      const err = new Error(
        `KNACK_TASK_BIN="${override}" is not the taskfile.dev Task CLI. ${TASK_BINARY_HINT}`,
      );
      err.code = 'ETASK_BIN_INVALID';
      throw err;
    }
    cachedTaskBinary = resolved;
    return cachedTaskBinary;
  }

  const found = findTaskfileDevBinary();
  if (!found) {
    const err = new Error(TASK_BINARY_HINT);
    err.code = 'ETASK_BIN_MISSING';
    throw err;
  }
  cachedTaskBinary = found;
  return cachedTaskBinary;
}

export function getTasksDir() {
  return tasksDir();
}

/** Resolve a taskfile argument to an absolute path under the tasks dir. */
export function resolveTaskfile(taskfile) {
  if (!taskfile) return path.join(tasksDir(), DEFAULT_TASKFILE);
  return path.isAbsolute(taskfile) ? taskfile : path.resolve(tasksDir(), taskfile);
}

/** Ensure a Taskfile exists; throws with a scaffold hint otherwise. */
export async function ensureTaskfile(taskfile) {
  const file = resolveTaskfile(taskfile);
  if (!(await fs.pathExists(file))) {
    const err = new Error(`Taskfile not found: ${file}. Create one with \`knack task init\`.`);
    err.code = 'ETASKFILE_NOT_FOUND';
    throw err;
  }
  return file;
}

/** List taskfile.dev Taskfiles under the tasks dir, sorted by filename. */
export async function listTaskfiles() {
  await fs.ensureDir(tasksDir());
  const entries = await fs.readdir(tasksDir(), { withFileTypes: true });
  const out = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!/\.ya?ml$/i.test(entry.name)) continue;
    out.push({ file: entry.name, path: path.join(tasksDir(), entry.name) });
  }
  return out.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
}

const isTaskBinaryMissing = (err) =>
  err?.code === 'ENOENT' ||
  err?.code === 'ETASK_BIN_MISSING' ||
  err?.code === 'ETASK_BIN_INVALID' ||
  (typeof err?.message === 'string' && err.message.includes('ENOENT'));

/** Re-throw as a friendly error when the taskfile.dev binary is unavailable. */
const rethrowBinaryError = (err) => {
  if (err?.code === 'ETASK_BIN_MISSING' || err?.code === 'ETASK_BIN_INVALID') throw err;
  if (isTaskBinaryMissing(err)) {
    const wrapped = new Error(TASK_BINARY_HINT);
    wrapped.code = 'ETASK_BIN_MISSING';
    throw wrapped;
  }
};

/**
 * List the tasks declared in a Taskfile via `task --list-all --json`.
 * Returns `{ taskfile, tasks }` where each task has `name`, `desc` and
 * `aliases` (aliases come from the JSON `aliases` array).
 */
export async function listTasks({ taskfile } = {}) {
  const file = await ensureTaskfile(taskfile);
  const bin = resolveTaskBinary();
  let result;
  try {
    result = await execa(bin, ['--list-all', '--json', '-t', file]);
  } catch (err) {
    rethrowBinaryError(err);
    throw new Error(
      `Failed to parse Taskfile ${file}: ${String(err?.stderr || err?.message || err).trim()}`,
    );
  }
  let parsed;
  try {
    parsed = JSON.parse(result.stdout);
  } catch {
    throw new Error(`"task --list-all --json" returned non-JSON output for ${file}`);
  }
  return {
    taskfile: file,
    tasks: Array.isArray(parsed?.tasks)
      ? parsed.tasks.map((t) => ({
          name: t.name,
          desc: t.desc || t.summary || '',
          aliases: Array.isArray(t.aliases) ? t.aliases : [],
        }))
      : [],
  };
}

/** Show `task --summary <name>` for a single task (executes nothing). */
export async function showTask({ taskfile, name }) {
  if (!name) throw new Error('Task name is required');
  const file = await ensureTaskfile(taskfile);
  const bin = resolveTaskBinary();
  try {
    const result = await execa(bin, ['--summary', name, '-t', file]);
    return { taskfile: file, name, summary: result.stdout };
  } catch (err) {
    rethrowBinaryError(err);
    throw new Error(String(err?.stderr || err?.message || err).trim());
  }
}

/**
 * Env for taskfile.dev runs: ensure a real `knack` binary is on PATH.
 * Interactive shells often only have the zsh/bash `knack` function, which
 * Taskfile cmds cannot see — so we install ~/.local/bin/knack and prepend it.
 */
export async function envForTaskRun(extra = {}) {
  const { shimPath } = await ensureKnackShim({ quiet: true });
  const shimDir = path.dirname(shimPath);
  const base = { ...process.env, ...extra };
  const pathEnv = String(base.PATH ?? process.env.PATH ?? '');
  const entries = pathEnv.split(path.delimiter).filter(Boolean);
  const shimResolved = path.resolve(shimDir);
  const already = entries.some((entry) => path.resolve(entry) === shimResolved);
  return {
    ...base,
    PATH: already ? pathEnv : `${shimDir}${path.delimiter}${pathEnv}`,
    RC_DIR: base.RC_DIR || process.env.RC_DIR || paths.base,
  };
}

/**
 * Run a task with `task -t <file> <name> -- args...`.
 *
 * With `stdio: 'inherit'` output streams straight to the terminal (CLI use);
 * with the default `'pipe'` the output is captured and returned so the REST
 * layer and MCP tools can surface it. `runTask` never throws for a failing
 * task in pipe mode — it returns `{ success: false, exitCode, stdout, stderr }`.
 */
export async function runTask({ taskfile, name, args = [], env = {}, stdio = 'pipe', timeoutMs } = {}) {
  if (!name) throw new Error('Task name is required');
  const file = await ensureTaskfile(taskfile);
  const bin = resolveTaskBinary();
  const taskEnv = await envForTaskRun(env);
  try {
    const result = await execa(
      bin,
      ['-t', file, name, '--', ...(Array.isArray(args) ? args : [])],
      { stdio, timeout: timeoutMs, env: taskEnv },
    );
    return {
      taskfile: file,
      name,
      args: Array.isArray(args) ? args : [],
      exitCode: result.exitCode,
      success: true,
      stdout: result.stdout ?? '',
      stderr: result.stderr ?? '',
    };
  } catch (err) {
    rethrowBinaryError(err);
    const exitCode = err?.exitCode ?? 1;
    if (stdio === 'inherit') {
      throw new Error(
        `Task "${name}" failed (exit code ${exitCode}): ${String(
          err?.shortMessage || err?.message || err,
        ).trim()}`,
      );
    }
    return {
      taskfile: file,
      name,
      args: Array.isArray(args) ? args : [],
      exitCode,
      success: false,
      stdout: err?.stdout ?? '',
      stderr: err?.stderr ?? '',
    };
  }
}

/** Scaffold template written by `knack task init` (taskfile.dev v3 schema). */
export const DEFAULT_TASKFILE_TEMPLATE = `# https://taskfile.dev
# Define your custom tasks here. Run them with:
#   knack task list
#   knack task run <task-name> [-- <args...>]
#
# Tasks run in this directory by default; use \`dir:\` to run elsewhere.
# Full reference: https://taskfile.dev/docs/guide
version: '3'

vars:
  GREETING: Hello from Knack!

tasks:
  default:
    desc: Print the default greeting
    cmds:
      - echo "{{.GREETING}}"
    silent: true

  hello:
    desc: Say hello (knack task run hello -- NAME)
    cmds:
      - echo "Hello, {{default "World" .CLI_ARGS}}!"
`;

/**
 * Scaffold a new Taskfile under the tasks dir. Throws `ETASKFILE_EXISTS`
 * unless `force` is set.
 */
export async function initTaskfile({ taskfile, force = false } = {}) {
  const file = resolveTaskfile(taskfile);
  await fs.ensureDir(path.dirname(file));
  if ((await fs.pathExists(file)) && !force) {
    const err = new Error(`Taskfile already exists: ${file}. Pass force=true to overwrite.`);
    err.code = 'ETASKFILE_EXISTS';
    throw err;
  }
  await fs.writeFile(file, DEFAULT_TASKFILE_TEMPLATE, 'utf8');
  return { taskfile: file, created: true };
}
