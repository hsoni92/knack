import prettyjson from 'prettyjson';
import chalk from 'chalk';
import { tableRender, fonts } from '../../common.js';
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

function printWorkspaceTree(groups) {
  console.log(fonts.text('Workspaces', 'WHITE'));
  for (const { workspace: ws, workers } of groups) {
    const dirty = ws.dirty ? chalk.yellow(' *') : '';
    const workerHint = workers.length
      ? chalk.dim(` · ${workers.length} worker${workers.length === 1 ? '' : 's'}`)
      : chalk.dim(' · no workers');
    console.log(
      `${chalk.bold(ws.repo)}  ${chalk.dim(ws.branch)}  ${chalk.dim(ws.mapDir)}${workerHint}${dirty}`
    );
    console.log(chalk.dim(`  main → workspace ${ws.repo}`));
    for (const w of workers) {
      const flags = [
        w.dirty ? chalk.yellow('dirty') : null,
        w.ahead ? chalk.green(`+${w.ahead}`) : null,
        w.behind ? chalk.red(`-${w.behind}`) : null,
      ]
        .filter(Boolean)
        .join(' ');
      const suffix = flags ? chalk.dim(` (${flags})`) : '';
      console.log(
        `  ${chalk.dim('└')} ${w.slug}  ${chalk.dim(w.branch)}${suffix}  ${chalk.dim(`→ workspace ${ws.repo} ${w.slug}`)}`
      );
    }
    if (workers.length === 0) {
      console.log(
        chalk.dim(`  └ add: knack workspace worker add ${ws.repo} <slug>`)
      );
    }
    console.log('');
  }
  console.log(
    chalk.dim(
      'cd: workspace <repo>  ·  workspace <repo> <slug>  ·  worker <slug> (inside a workspace tree)'
    )
  );
}

export function register(program) {
  const wsCmd = program.command('workspace').description('Git-map project workspaces and parallel workers');

  wsCmd
    .command('list')
    .description('List workspaces and nested workers (default: tree). Use --flat for table only.')
    .option('--flat', 'Table view without nested workers')
    .action(async (opts) => {
      try {
        const manager = new WorkspaceManager();
        if (opts.flat) {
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
          return;
        }

        const groups = await manager.listWithWorkers();
        if (groups.length === 0) {
          console.log('No workspaces yet. Run: knack workspace init <repo>');
          return;
        }
        printWorkspaceTree(groups);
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
          if (rows.length === 0) {
            console.log('No workers yet. Add one: knack workspace worker add <repo> <slug>');
            return;
          }
          tableRender(rows, 'Workers (all workspaces)', {
            columns: [
              { width: 14, alignment: 'left' },
              { width: 20, alignment: 'left' },
              { width: 12, alignment: 'left' },
              { width: 28, alignment: 'left' },
              { width: 6, alignment: 'left' },
              { width: 6, alignment: 'right' },
              { width: 6, alignment: 'right' },
            ],
          });
          return;
        }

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