import prettyjson from 'prettyjson';
import { tableRender } from '../../common.js';
import {
  WorkspaceManager,
  promptSequenceInitWorkspace,
  resolveWorkspaceInitInput,
  promptSequenceAddWorker,
  resolveWorkerAddInput,
  promptSequenceWorkerStatus,
  promptSequenceRemoveWorker,
} from '../../managers/workspaceManager.js';
import { extractCliErrorMessage } from '../lib.js';

export function register(program) {
  const wsCmd = program.command('workspace').description('Git-map project workspaces and parallel workers');

  wsCmd
    .command('list')
    .description('List initialized workspaces (from git map)')
    .action(async () => {
      try {
        const manager = new WorkspaceManager();
        const rows = await manager.listForTable();
        if (rows.length === 0) {
          console.log('No workspaces yet. Run: knack workspace init <repo>');
          return;
        }
        tableRender(rows, 'Workspaces', {
          columns: [
            { width: 18, alignment: 'left' },
            { width: 22, alignment: 'left' },
            { width: 14, alignment: 'left' },
            { width: 8, alignment: 'right' },
            { width: 6, alignment: 'left' },
          ],
        });
      } catch (err) {
        console.error(extractCliErrorMessage(err));
        process.exit(1);
      }
    });

  wsCmd
    .command('init')
    .description('Initialize workspace for a git-map repo (syncs clone, writes .knack metadata)')
    .argument('[repo]', 'Repo name (basename from git map)')
    .option('--no-sync', 'Skip knack git map-sync before init')
    .action(async (repo, opts) => {
      try {
        if (!repo) {
          await promptSequenceInitWorkspace();
          return;
        }
        const payload = await resolveWorkspaceInitInput({ repo });
        const manager = new WorkspaceManager();
        const result = await manager.init(payload.repoName, { sync: opts.sync !== false });
        console.log(prettyjson.render(result));
      } catch (err) {
        console.error(extractCliErrorMessage(err));
        process.exit(1);
      }
    });

  wsCmd
    .command('status')
    .description('Main clone + all workers (branch, dirty, ahead/behind)')
    .argument('[repo]', 'Repo name')
    .action(async (repo) => {
      try {
        if (!repo) {
          const status = await promptSequenceWorkerStatus();
          console.log(prettyjson.render(status));
          return;
        }
        const manager = new WorkspaceManager();
        const result = await manager.getWorkspaceStatus(repo);
        console.log(prettyjson.render(result));
      } catch (err) {
        console.error(extractCliErrorMessage(err));
        process.exit(1);
      }
    });

  wsCmd
    .command('path')
    .description('Print path to main clone for a workspace')
    .argument('<repo>', 'Repo name')
    .action(async (repo) => {
      try {
        const manager = new WorkspaceManager();
        const mainPath = await manager.getMainPath(repo);
        console.log(mainPath);
      } catch (err) {
        console.error(extractCliErrorMessage(err));
        process.exit(1);
      }
    });

  const workerCmd = wsCmd.command('worker').description('Parallel worktrees on a workspace');

  workerCmd
    .command('list')
    .description('List workers for a repo')
    .argument('<repo>', 'Repo name')
    .action(async (repo) => {
      try {
        const manager = new WorkspaceManager();
        const rows = await manager.listWorkersForTable(repo);
        if (rows.length === 0) {
          console.log(`No workers. Add one: knack workspace worker add ${repo} <slug> --kind feature`);
          return;
        }
        tableRender(rows, `Workers · ${repo}`, {
          columns: [
            { width: 20, alignment: 'left' },
            { width: 12, alignment: 'left' },
            { width: 28, alignment: 'left' },
            { width: 6, alignment: 'left' },
            { width: 6, alignment: 'right' },
            { width: 6, alignment: 'right' },
          ],
        });
      } catch (err) {
        console.error(extractCliErrorMessage(err));
        process.exit(1);
      }
    });

  workerCmd
    .command('add')
    .description('Add a worker worktree (branch from kind + slug)')
    .argument('[repo]', 'Repo name')
    .argument('[slug]', 'Worker slug')
    .option('--kind <kind>', 'bugfix | feature | enhancement | chore', 'feature')
    .option('--base <ref>', 'Base ref for new branch', 'main')
    .option('--branch <name>', 'Exact branch name (overrides kind/slug)')
    .option('--use-existing-branch', 'Attach worktree to existing branch')
    .action(async (repo, slug, opts) => {
      try {
        if (!repo || !slug) {
          await promptSequenceAddWorker({ repo, slug, kind: opts.kind });
          return;
        }
        const payload = await resolveWorkerAddInput({ repo, slug, kind: opts.kind });
        const manager = new WorkspaceManager();
        const result = await manager.workerAdd(payload.repoName, payload.slug, {
          kind: payload.kind,
          base: opts.base,
          branch: opts.branch,
          useExistingBranch: Boolean(opts.useExistingBranch),
        });
        console.log(prettyjson.render(result));
      } catch (err) {
        console.error(extractCliErrorMessage(err));
        process.exit(1);
      }
    });

  workerCmd
    .command('remove')
    .description('Remove a worker worktree')
    .argument('[repo]', 'Repo name')
    .argument('[slug]', 'Worker slug')
    .option('-f, --force', 'Force remove (dirty worktree)')
    .action(async (repo, slug, opts) => {
      try {
        if (!repo || !slug) {
          await promptSequenceRemoveWorker(repo, slug, opts);
          return;
        }
        const manager = new WorkspaceManager();
        const result = await manager.workerRemove(repo, slug, { force: Boolean(opts.force) });
        console.log(prettyjson.render(result));
      } catch (err) {
        console.error(extractCliErrorMessage(err));
        process.exit(1);
      }
    });

  workerCmd
    .command('status')
    .description('Status for one worker')
    .argument('<repo>', 'Repo name')
    .argument('<slug>', 'Worker slug')
    .action(async (repo, slug) => {
      try {
        const manager = new WorkspaceManager();
        const result = await manager.getWorkerStatus(repo, slug);
        console.log(prettyjson.render(result));
      } catch (err) {
        console.error(extractCliErrorMessage(err));
        process.exit(1);
      }
    });

  workerCmd
    .command('path')
    .description('Print worker worktree path (for shell cd)')
    .argument('<repo>', 'Repo name')
    .argument('<slug>', 'Worker slug')
    .action(async (repo, slug) => {
      try {
        const manager = new WorkspaceManager();
        const workPath = await manager.getWorkerPath(repo, slug);
        console.log(workPath);
      } catch (err) {
        console.error(extractCliErrorMessage(err));
        process.exit(1);
      }
    });

  workerCmd
    .command('make')
    .description('Run make in a worker tree')
    .argument('<repo>', 'Repo name')
    .argument('<slug>', 'Worker slug')
    .argument('[makeArgs...]', 'Make targets')
    .action(async (repo, slug, makeArgs) => {
      try {
        const manager = new WorkspaceManager();
        const result = await manager.runMake(repo, slug, makeArgs);
        console.log(prettyjson.render(result));
      } catch (err) {
        console.error(extractCliErrorMessage(err));
        process.exit(1);
      }
    });
}