/** Curated usage examples keyed by commander path (without the `knack` prefix). */
const EXAMPLES = Object.freeze({
  backup: ['knack backup'],
  restore: ['knack restore', 'knack restore --dir ~/restore-target'],
  configure: ['knack configure'],
  version: ['knack version'],
  update: ['knack update'],
  uninstall: ['knack uninstall', 'knack uninstall --yes'],
  guide: ['knack guide'],
  rollback: ['knack rollback', 'knack rollback abc1234'],
  onboard: ['knack onboard'],

  tunnel: ['knack tunnel list'],
  'tunnel start': ['knack tunnel start <name>'],
  'tunnel stop': ['knack tunnel stop <name>'],
  'tunnel list': ['knack tunnel list'],
  'tunnel delete': ['knack tunnel delete <name>'],

  db: ['knack db protect'],
  'db protect': ['knack db protect'],
  'db unprotect': ['knack db unprotect'],

  git: ['knack git list'],
  'git list': ['knack git list'],
  'git add': ['knack git add'],
  'git delete': ['knack git delete <credential-name>'],
  'git clone': ['knack git clone <url>'],
  'git remote-auth': ['knack git remote-auth'],
  'git map-list': ['knack git map-list'],
  'git map-add': [
    'knack git map-add',
    'knack git map-add --dir Projects/github -c my-github --repo https://github.com/org/repo.git --base develop',
  ],
  'git map-sync': ['knack git map-sync', 'knack git map-sync --repo my-app'],
  'git dry-run': ['knack git dry-run'],

  credential: ['knack credential list'],
  'credential list': ['knack credential list'],
  'credential add': ['knack credential add'],

  filesystem: ['knack filesystem backup'],
  'filesystem backup': ['knack filesystem backup'],
  'filesystem restore': ['knack filesystem restore'],

  'fs-atlas': ['knack fs-atlas tree'],
  'fs-atlas tree': ['knack fs-atlas tree'],

  host: ['knack host list'],
  'host list': ['knack host list'],
  'host add': ['knack host add'],
  'host login': ['knack host login <host>'],
  'host portforward': ['knack host portforward <host> <profile>'],
  'host send': ['knack host send <host> <local-file>'],

  discord: ['knack discord send'],
  'discord send': ['knack discord send'],
  'discord send-file': ['knack discord send-file <paths...>'],
  'discord read': ['knack discord read'],

  email: ['knack email send'],
  'email send': ['knack email send'],

  workspace: ['knack workspace list'],
  'workspace list': ['knack workspace list', 'knack workspace list --flat'],
  'workspace init': ['knack workspace init <repo>', 'knack workspace init'],
  'workspace remove': [
    'knack workspace remove <repo>',
    'knack workspace remove artemis',
    'knack workspace remove artemis -f --delete-clones',
  ],
  'workspace status': ['knack workspace status <repo>'],
  'workspace path': ['knack workspace path <repo>', 'knack workspace my-repo'],
  'workspace resolve-cwd': ['knack workspace resolve-cwd'],
  'workspace worker': ['knack workspace worker list <repo>'],
  'workspace worker list': ['knack workspace worker list <repo>', 'knack workspace worker list'],
  'workspace worker add': [
    'knack workspace worker add <repo> <slug>',
    'knack workspace worker add botium-box core-fixes',
    'knack workspace worker add my-repo hotfix --branch develop',
  ],
  'workspace worker remove': ['knack workspace worker remove <repo> <slug>', 'knack workspace worker remove my-repo slug -f'],
  'workspace worker status': ['knack workspace worker status <repo> <slug>'],
  'workspace worker path': ['knack workspace worker path <repo> <slug>'],
  'workspace worker make': ['knack workspace worker make <repo> <slug> build test'],

  task: ['knack task list'],
  'task list': ['knack task list'],
  'task run': ['knack task run <task-name>', 'knack task run build -- --verbose'],
  'task show': ['knack task show <task-name>'],
  'task init': ['knack task init'],
  'task taskfiles': ['knack task taskfiles'],

  kit: ['knack kit list'],
  'kit list': ['knack kit list'],
  'kit show': ['knack kit show <kit-id>'],
  'kit run': ['knack kit run <kit-id>'],
  'kit dashboard': ['knack kit dashboard'],
  dashboard: ['knack dashboard', 'knack kit dashboard'],
});

/**
 * @param {string} key Commander path without `knack` (e.g. `workspace worker add`)
 * @returns {string[]}
 */
export function getGuideExamples(key) {
  const k = String(key ?? '').trim();
  if (EXAMPLES[k]) return [...EXAMPLES[k]];
  if (!k) return ['knack --help'];
  return [`knack ${k}`, `knack ${k} --help`];
}