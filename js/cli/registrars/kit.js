import prettyjson from 'prettyjson';
import { fonts, tableRender } from '../../common.js';
import { listKits, getKit, runKit } from '../../managers/kitManager.js';
import {
  dashboardFilePath,
  readDashboard,
  refreshDashboard,
} from '../../managers/dashboardManager.js';
import { runDashboardInk } from '../../ui/DashboardApp.js';

function renderDashboardTable(snapshot) {
  const rows = [
    { area: 'Generated', value: snapshot.generatedAt },
    { area: 'Install', value: snapshot.install?.base ?? '—' },
    {
      area: 'Git HEAD',
      value: snapshot.install?.head?.hash?.slice(0, 7) ?? '—',
    },
    {
      area: 'Git map',
      value: `${snapshot.gitMap?.entries ?? 0} entries · ${snapshot.gitMap?.repositories ?? 0} repos`,
    },
    {
      area: 'Repo sweep',
      value: [
        `clean ${snapshot.gitMap?.sweep?.clean ?? 0}`,
        `dirty ${snapshot.gitMap?.sweep?.dirty ?? 0}`,
        `behind ${snapshot.gitMap?.sweep?.behind ?? 0}`,
        `ahead ${snapshot.gitMap?.sweep?.ahead ?? 0}`,
        `missing ${snapshot.gitMap?.sweep?.missing ?? 0}`,
      ].join(' · '),
    },
    { area: 'Workspaces', value: `${snapshot.workspaces?.initialized ?? 0} · ${snapshot.workspaces?.workers ?? 0} workers` },
    { area: 'Hosts', value: String(snapshot.hosts?.count ?? 0) },
    { area: 'Credentials', value: String(snapshot.credentials?.count ?? 0) },
    {
      area: 'Tunnels',
      value: `${snapshot.tunnels?.online ?? 0} online / ${snapshot.tunnels?.total ?? 0}`,
    },
    {
      area: 'Backup',
      value: snapshot.backup?.configured ? `configured (${snapshot.backup.username ?? 'user'})` : 'not configured',
    },
    {
      area: 'Internet',
      value:
        snapshot.network?.internet === null
          ? '—'
          : snapshot.network?.internet
            ? 'reachable'
            : 'unreachable',
    },
  ];

  tableRender(rows, 'Knack dashboard', {
    columns: [
      { width: 18, alignment: 'left' },
      { width: 72, alignment: 'left' },
    ],
  });

  const runs = snapshot.kits?.lastRun ?? {};
  const kitNames = Object.keys(runs);
  if (kitNames.length > 0) {
    console.log('');
    console.log(fonts.text('Recent kit runs', 'CYAN'));
    const kitRows = kitNames.map((name) => ({
      kit: name,
      at: runs[name].at,
      success: runs[name].success ? 'yes' : 'no',
    }));
    kitRows.unshift({ kit: 'Kit', at: 'When', success: 'OK' });
    tableRender(kitRows, '', {
      columns: [
        { width: 16, alignment: 'left' },
        { width: 28, alignment: 'left' },
        { width: 6, alignment: 'left' },
      ],
    });
  }

  console.log('');
  console.log(`${fonts.text('JSON:', 'YELLOW')} ${dashboardFilePath()}`);
}

export function register(program) {
  const kitCmd = program.command('kit').description('Named playbooks (filesystem/kits)');

  kitCmd
    .command('list')
    .description('List available kits')
    .action(async () => {
      const kits = await listKits();
      if (kits.length === 0) {
        console.log(
          fonts.text('No kits found. Add YAML files under filesystem/kits/.', 'YELLOW'),
        );
        return;
      }
      const table = [
        { name: 'Name', description: 'Description', steps: 'Steps' },
        ...kits.map((k) => ({
          name: k.name,
          description: k.description || '—',
          steps: String(k.steps.length),
        })),
      ];
      tableRender(table, 'Knack kits', {
        columns: [
          { width: 16, alignment: 'left' },
          { width: 48, alignment: 'left' },
          { width: 8, alignment: 'left' },
        ],
      });
    });

  kitCmd
    .command('show')
    .description('Show kit definition')
    .argument('<name>', 'Kit name')
    .action(async (name) => {
      const kit = await getKit(name);
      console.log(prettyjson.render({
        name: kit.name,
        description: kit.description,
        file: kit.file,
        steps: kit.steps,
      }));
    });

  kitCmd
    .command('run')
    .description('Run a kit playbook')
    .argument('<name>', 'Kit name')
    .option('--dry-run', 'Print steps without executing')
    .action(async (name, opts) => {
      try {
        const result = await runKit(name, { dryRun: Boolean(opts.dryRun) });
        if (opts.dryRun) {
          console.log(prettyjson.render(result));
          return;
        }
        if (result.success) {
          console.log(fonts.text(`Kit "${name}" completed.`, 'GREEN'));
        } else {
          console.log(fonts.text(`Kit "${name}" finished with errors.`, 'YELLOW'));
          process.exit(1);
        }
      } catch (err) {
        console.error(err.message || err);
        process.exit(1);
      }
    });

  program
    .command('dashboard')
    .description('Appliance status snapshot (filesystem/jsondb/dashboard.json)')
    .option('--fetch', 'git fetch each mapped repo before sweep')
    .option('--json', 'Print JSON only (implies refresh)')
    .option('--cached', 'Print last saved snapshot without rebuilding')
    .action(async (opts) => {
      let snapshot;
      if (opts.cached) {
        snapshot = await readDashboard();
        if (!snapshot) {
          console.error('No dashboard on disk. Run: knack dashboard');
          process.exit(1);
        }
      } else {
        snapshot = await refreshDashboard({
          fetch: Boolean(opts.fetch),
          checkInternet: true,
        });
      }

      if (opts.json) {
        console.log(JSON.stringify(snapshot, null, 2));
        return;
      }
      if (process.stdout.isTTY) {
        await runDashboardInk(snapshot, () =>
          refreshDashboard({
            fetch: Boolean(opts.fetch),
            checkInternet: true,
          })
        );
        return;
      }
      renderDashboardTable(snapshot);
    });
}