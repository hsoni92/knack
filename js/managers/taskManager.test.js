import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs-extra';
import os from 'os';
import path from 'path';

let tasksHome;
let binHome;
let mod;
let savedPath;
let savedTaskBin;

const SAMPLE_TASKFILE = `version: '3'

vars:
  GREETING: Hello

tasks:
  default:
    desc: Default task
    cmds:
      - echo "default"
  greet:
    desc: Greet someone
    cmds:
      - echo "{{.GREETING}}, {{.NAME}}!"
    vars:
      NAME: World
  hello:
    aliases: [hi]
    cmds:
      - echo "hello"
  which-knack:
    desc: Print path to knack on PATH
    cmds:
      - command -v knack
`;

const writeFakeBin = async (dir, name, { taskfileDev = false } = {}) => {
  const file = path.join(dir, name);
  // Embed go-task markers only for the fake taskfile.dev binary.
  const marker = taskfileDev ? '# --taskfile github.com/go-task/task\n' : '# taskwarrior fake\n';
  await fs.writeFile(file, `#!/bin/sh\n${marker}echo "fake-${name}"\n`);
  await fs.chmod(file, 0o755);
  return file;
};

describe('TaskManager (taskfile.dev)', () => {
  beforeAll(async () => {
    tasksHome = await fs.mkdtemp(path.join(os.tmpdir(), 'knack-tasks-'));
    binHome = await fs.mkdtemp(path.join(os.tmpdir(), 'knack-task-bins-'));
    await fs.writeFile(path.join(tasksHome, 'Taskfile.yml'), SAMPLE_TASKFILE);
    await fs.writeFile(path.join(tasksHome, 'extra.yaml'), 'version: 3\ntasks: {}\n');
    await fs.writeFile(path.join(tasksHome, 'README.md'), 'not a taskfile');
    process.env.KNACK_TASKS_DIR = tasksHome;
    savedPath = process.env.PATH;
    savedTaskBin = process.env.KNACK_TASK_BIN;
    delete process.env.KNACK_TASK_BIN;
    vi.resetModules();
    mod = await import('./taskManager.js');
  });

  beforeEach(() => {
    mod.resetTaskBinaryCache();
    process.env.PATH = savedPath;
    if (savedTaskBin === undefined) delete process.env.KNACK_TASK_BIN;
    else process.env.KNACK_TASK_BIN = savedTaskBin;
  });

  afterAll(async () => {
    await fs.remove(tasksHome);
    await fs.remove(binHome);
    delete process.env.KNACK_TASKS_DIR;
    process.env.PATH = savedPath;
    if (savedTaskBin === undefined) delete process.env.KNACK_TASK_BIN;
    else process.env.KNACK_TASK_BIN = savedTaskBin;
  });

  it('reads the tasks dir from the environment', () => {
    expect(mod.getTasksDir()).toBe(tasksHome);
  });

  it('resolves the default Taskfile under the tasks dir', () => {
    expect(mod.resolveTaskfile()).toBe(path.join(tasksHome, 'Taskfile.yml'));
    expect(mod.resolveTaskfile('extra.yaml')).toBe(path.join(tasksHome, 'extra.yaml'));
    expect(mod.resolveTaskfile('/abs/path/Taskfile.yml')).toBe('/abs/path/Taskfile.yml');
  });

  it('initTaskfile scaffolds a Taskfile and refuses to overwrite without force', async () => {
    const file = path.join(tasksHome, 'nested', 'fresh.yml');
    const created = await mod.initTaskfile({ taskfile: file });
    expect(created.taskfile).toBe(file);
    expect(await fs.pathExists(file)).toBe(true);

    await expect(mod.initTaskfile({ taskfile: file })).rejects.toMatchObject({
      code: 'ETASKFILE_EXISTS',
    });
    await mod.initTaskfile({ taskfile: file, force: true }); // no throw
  });

  it('ensureTaskfile throws a helpful ETASKFILE_NOT_FOUND error', async () => {
    await expect(mod.ensureTaskfile('missing.yml')).rejects.toMatchObject({
      code: 'ETASKFILE_NOT_FOUND',
    });
  });

  it('listTaskfiles finds only yaml/yml files, sorted', async () => {
    const files = await mod.listTaskfiles();
    expect(files.map((f) => f.file)).toEqual(['Taskfile.yml', 'extra.yaml']);
  });

  describe('taskfile.dev binary resolution', () => {
    it('accepts binaries that embed go-task markers and rejects others', async () => {
      const good = await writeFakeBin(binHome, 'good-task', { taskfileDev: true });
      const bad = await writeFakeBin(binHome, 'bad-task', { taskfileDev: false });
      expect(mod.isTaskfileDevBinary(good)).toBe(true);
      expect(mod.isTaskfileDevBinary(bad)).toBe(false);
    });

    it('rejects Homebrew Taskwarrior Cellar paths even with markers', async () => {
      const cellar = path.join(binHome, 'Cellar', 'task', '3.5.0', 'bin');
      await fs.ensureDir(cellar);
      const tw = await writeFakeBin(cellar, 'task', { taskfileDev: true });
      expect(mod.isTaskfileDevBinary(tw)).toBe(false);
    });

    it('prefers go-task over a Taskwarrior task on PATH', async () => {
      const pathDir = path.join(binHome, 'path-prefer');
      await fs.ensureDir(pathDir);
      const goTask = await writeFakeBin(pathDir, 'go-task', { taskfileDev: true });
      await writeFakeBin(pathDir, 'task', { taskfileDev: false });
      process.env.PATH = `${pathDir}${path.delimiter}${savedPath}`;
      delete process.env.KNACK_TASK_BIN;
      expect(mod.resolveTaskBinary()).toBe(goTask);
    });

    it('skips Taskwarrior `task` and uses a later taskfile.dev `task`', async () => {
      const first = path.join(binHome, 'path-first');
      const second = path.join(binHome, 'path-second');
      await fs.ensureDir(first);
      await fs.ensureDir(second);
      await writeFakeBin(first, 'task', { taskfileDev: false });
      const real = await writeFakeBin(second, 'task', { taskfileDev: true });
      process.env.PATH = `${first}${path.delimiter}${second}`;
      delete process.env.KNACK_TASK_BIN;
      expect(mod.resolveTaskBinary()).toBe(real);
    });

    it('does not treat a Taskwarrior PATH entry as taskfile.dev', async () => {
      const pathDir = path.join(binHome, 'path-tw-only');
      await fs.ensureDir(pathDir);
      const tw = await writeFakeBin(pathDir, 'task', { taskfileDev: false });
      process.env.PATH = pathDir;
      delete process.env.KNACK_TASK_BIN;
      const found = mod.findTaskfileDevBinary();
      // May still find a real go-task via well-known paths; never the Taskwarrior fake.
      expect(found).not.toBe(tw);
      if (!found) {
        expect(() => mod.resolveTaskBinary()).toThrow(/taskfile\.dev/);
      } else {
        expect(mod.isTaskfileDevBinary(found)).toBe(true);
      }
    });

    it('honors KNACK_TASK_BIN when it is taskfile.dev', async () => {
      const custom = await writeFakeBin(binHome, 'custom-go-task', { taskfileDev: true });
      process.env.KNACK_TASK_BIN = custom;
      process.env.PATH = '';
      expect(mod.resolveTaskBinary()).toBe(custom);
    });

    it('rejects KNACK_TASK_BIN when it is not taskfile.dev', async () => {
      const tw = await writeFakeBin(binHome, 'custom-tw', { taskfileDev: false });
      process.env.KNACK_TASK_BIN = tw;
      expect(() => mod.resolveTaskBinary()).toThrow(/KNACK_TASK_BIN/);
    });

    it('envForTaskRun installs the knack shim and puts it on PATH', async () => {
      const env = await mod.envForTaskRun({});
      const shimDir = path.join(os.homedir(), '.local', 'bin');
      const onPath = env.PATH.split(path.delimiter).some((entry) => path.resolve(entry) === path.resolve(shimDir));
      expect(onPath).toBe(true);
      expect(env.RC_DIR).toBeTruthy();
      expect(await fs.pathExists(path.join(shimDir, 'knack'))).toBe(true);
    });
  });

  describe('integration with the taskfile.dev binary', () => {
    const resolveRealBin = () => {
      mod.resetTaskBinaryCache();
      delete process.env.KNACK_TASK_BIN;
      process.env.PATH = savedPath;
      return mod.findTaskfileDevBinary();
    };

    it('listTasks parses --list-all --json', async ({ skip }) => {
      const realBin = resolveRealBin();
      if (!realBin) skip();
      process.env.KNACK_TASK_BIN = realBin;
      mod.resetTaskBinaryCache();
      const { taskfile, tasks } = await mod.listTasks();
      expect(taskfile).toBe(path.join(tasksHome, 'Taskfile.yml'));
      const names = tasks.map((t) => t.name);
      expect(names).toEqual(expect.arrayContaining(['default', 'greet', 'hello']));
      const greet = tasks.find((t) => t.name === 'greet');
      expect(greet.desc).toBe('Greet someone');
      const hello = tasks.find((t) => t.name === 'hello');
      expect(hello.aliases).toContain('hi');
    });

    it('runTask captures stdout and returns success', async ({ skip }) => {
      const realBin = resolveRealBin();
      if (!realBin) skip();
      process.env.KNACK_TASK_BIN = realBin;
      mod.resetTaskBinaryCache();
      const result = await mod.runTask({ name: 'greet' });
      expect(result.success).toBe(true);
      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain('Hello, World!');
    });

    it('runTask forwards args after --', async ({ skip }) => {
      const realBin = resolveRealBin();
      if (!realBin) skip();
      process.env.KNACK_TASK_BIN = realBin;
      mod.resetTaskBinaryCache();
      const result = await mod.runTask({ name: 'greet', args: ['--flag', 'value'] });
      expect(result.success).toBe(true);
      expect(result.stdout).toContain('Hello, World!');
    });

    it('runTask returns success:false for a failing task', async ({ skip }) => {
      const realBin = resolveRealBin();
      if (!realBin) skip();
      process.env.KNACK_TASK_BIN = realBin;
      mod.resetTaskBinaryCache();
      const result = await mod.runTask({ name: 'does-not-exist' });
      expect(result.success).toBe(false);
      expect(result.exitCode).toBeGreaterThan(0);
      expect(result.stderr).toMatch(/does-not-exist/);
    });

    it('showTask returns a summary without running the task', async ({ skip }) => {
      const realBin = resolveRealBin();
      if (!realBin) skip();
      process.env.KNACK_TASK_BIN = realBin;
      mod.resetTaskBinaryCache();
      const { name, summary } = await mod.showTask({ name: 'greet' });
      expect(name).toBe('greet');
      expect(summary).toContain('Greet someone');
    });

    it('runTask exposes knack on PATH for Taskfile cmds', async ({ skip }) => {
      const realBin = resolveRealBin();
      if (!realBin) skip();
      process.env.KNACK_TASK_BIN = realBin;
      mod.resetTaskBinaryCache();
      const result = await mod.runTask({ name: 'which-knack' });
      expect(result.success).toBe(true);
      expect(result.stdout).toMatch(/knack/);
    });
  });
});
