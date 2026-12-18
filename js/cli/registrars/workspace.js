import prettyjson from 'prettyjson';
import { printKnackCatalog } from '../../common.js';
import {
  workspaceTreeCatalog,
  workspaceFlatCatalog,
  workersForRepoCatalog,
  allWorkersCatalog,
} from '../catalog-views.js';
import {
  WorkspaceManager,
  promptSequenceInitWorkspace,
  resolveWorkspaceInitInput,
  promptSequenceAddWorker,
  resolveWorkerAddInput,
  promptSequenceWorkerStatus,
  promptSequenceRemoveWorker,
  resolveWorkspaceRemoveInput,
  promptSequenceRemoveWorkspace,
} from '../../managers/workspaceManager.js';
import { extractCliErrorMessage } from '../lib.js';

const WORKSPACE_LIST_FOOTER =
  'cd: workspace <repo>  ·  workspace <repo> <slug>  ·  worker <slug> (inside a workspace tree)';

export function register(program) {
  const wsCmd = program.command('workspace').description('Git-map project workspaces and parallel workers');

  wsCmd
    .command('list')
    .description('List workspaces and nested workers (default). Use --flat for main clones only.')
    .option('--flat', 'Main clones only (no nested workers)')
    .action(async (opts) => {
      try {
        const manager = new WorkspaceManager();
        if (opts.flat) {
          const rows = await manager.listForTable();
          printKnackCatalog({
            tag: 'workspace',
            title: 'Workspaces',
            entries: workspaceFlatCatalog(rows),
            emptyMessage: 'No workspaces yet. Run: knack workspace init <repo>',
          });
          return;
        }

        const groups = await manager.listWithWorkers();
        printKnackCatalog({
          tag: 'workspace',
          title: 'Workspaces',
          subtitle: groups.length
            ? `${groups.length} workspace${groups.length === 1 ? '' : 's'}`
            : undefined,
          entries: workspaceTreeCatalog(groups),
          emptyMessage: 'No workspaces yet. Run: knack workspace init <repo>',
          footer: groups.length ? WORKSPACE_LIST_FOOTER : undefined,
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
    .command('remove')
    .description('Unregister workspace (removes workers and .knack metadata; main clone kept unless --delete-clones)')
    .argument('[repo]', 'Repo name')
    .option('-f, --force', 'Remove dirty worker clones; with --delete-clones, remove dirty main clone too')
    .option('--delete-clones', 'Delete main clone and workers directory from disk')
    .action(async (repo, opts) => {
      try {
        if (!repo) {
          const result = await promptSequenceRemoveWorkspace(undefined, opts);
          if (result) console.log(prettyjson.render(result));
          return;
        }
        const payload = await resolveWorkspaceRemoveInput({ repo });
        const manager = new WorkspaceManager();
        const result = await manager.remove(payload.repoName, {
          force: Boolean(opts.force),
          deleteClones: Boolean(opts.deleteClones),
        });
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
    .description('Print path to main clone or worker directory (supports fuzzy matching)')
    .argument('<target>', 'Workspace repo name, worker slug, or fuzzy query')
    .action(async (target) => {
      try {
        const manager = new WorkspaceManager();
        const resolvedPath = await manager.resolveNavigationTarget(target);
        console.log(resolvedPath);
      } catch (err) {
        console.error(extractCliErrorMessage(err));
        process.exit(1);
      }
    });

  wsCmd
    .command('resolve-cwd')
    .description('Print workspace repo (tab slug) when cwd is inside a workspace or worker tree')
    .option('--json', 'Emit JSON')
    .action(async (opts) => {
      try {
        const manager = new WorkspaceManager();
        const resolved = await manager.resolveWorkspaceRepoFromPath();
        if (!resolved) {
          console.error('Not inside a knack workspace or worker clone.');
          process.exit(1);
        }
        if (opts.json) {
          console.log(JSON.stringify(resolved));
          return;
        }
        if (resolved.role === 'worker' && resolved.slug) {
          console.log(`${resolved.repoName}\t${resolved.slug}`);
          return;
        }
        console.log(resolved.repoName);
      } catch (err) {
        console.error(extractCliErrorMessage(err));
        process.exit(1);
      }
    });

  const workerCmd = wsCmd.command('worker').description('Parallel repo clones for a workspace (separate from main)');

  workerCmd
    .command('list')
    .description('List workers for a repo, or all repos when [repo] is omitted')
    .argument('[repo]', 'Repo name (optional — lists every worker when omitted)')
    .action(async (repo) => {
      try {
        const manager = new WorkspaceManager();
        if (!repo?.trim()) {
          const rows = await manager.listAllWorkersForTable();
          printKnackCatalog({
            tag: 'workspace',
            title: 'Workers',
            subtitle: rows.length
              ? `${rows.length} worker${rows.length === 1 ? '' : 's'} · all workspaces`
              : 'All workspaces',
            entries: allWorkersCatalog(rows),
            emptyMessage: 'No workers yet. Add one: knack workspace worker add <repo> <slug>',
          });
          return;
        }

        const rows = await manager.listWorkersForTable(repo);
        printKnackCatalog({
          tag: 'workspace',
          title: 'Workers',
          subtitle: repo,
          entries: workersForRepoCatalog(rows),
          emptyMessage: `No workers. Add one: knack workspace worker add ${repo} <slug> --kind feature`,
        });
      } catch (err) {
        console.error(extractCliErrorMessage(err));
        process.exit(1);
      }
    });

  workerCmd
    .command('add')
    .description('Clone a fresh worker repo at git map base_branch (independent of main checkout)')
    .argument('[repo]', 'Repo name')
    .argument('[slug]', 'Worker slug')
    .option('--kind <kind>', 'bugfix | feature | enhancement | chore (metadata only)', 'feature')
    .option(
      '--base <ref>',
      'Resolve clone start ref (default: git map base_branch, else remote default)'
    )
    .option('--branch <name>', 'Branch to check out after clone (default: resolved base)')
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
        });
        console.log(prettyjson.render(result));
      } catch (err) {
        console.error(extractCliErrorMessage(err));
        process.exit(1);
      }
    });

  workerCmd
    .command('remove')
    .description('Remove a worker clone')
    .argument('[repo]', 'Repo name')
    .argument('[slug]', 'Worker slug')
    .option('-f, --force', 'Force remove (dirty clone)')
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
    .description('Print worker clone path (for shell cd)')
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