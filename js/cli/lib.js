import { fonts } from '../common.js';

export const TEXT_INTERNET_ALERT = `${fonts.text('Host unreachable.', 'RED')} Please check your internet connection.`;

export const extractCliErrorMessage = (error) => {
    if (!error) return 'Unknown error';
    const parts = [];
    if (error.message && error.message !== 'AggregateError') {
        parts.push(error.message);
    }
    if (error.code) {
        parts.push(error.code);
    }
    if (Array.isArray(error.errors)) {
        error.errors.forEach((inner) => {
            if (inner?.message && inner.message !== 'AggregateError') {
                parts.push(inner.message);
            }
            if (inner?.code) {
                parts.push(inner.code);
            }
        });
    }
    if (error.cause?.message && error.cause.message !== 'AggregateError') {
        parts.push(error.cause.message);
    }
    if (parts.length === 0) {
        return String(error);
    }
    return [...new Set(parts)].join(' | ');
};

export const SKIP_INTERNET_CHECK = new Set([
    'version',
    'configure',
    'rollback',
    'db',
    'docs',
    'guide',
    'workspace',
    'task',
    'onboard',
    'kit',
    'dashboard',
    'uninstall',
]);

export function shouldSkipInternetCheck() {
    const first = process.argv[2];
    return (
        !first ||
        first.startsWith('-') ||
        first === 'help' ||
        SKIP_INTERNET_CHECK.has(first)
    );
}

const REGISTRAR_LOADERS = {
    core: () => import('./registrars/core.js'),
    tunnel: () => import('./registrars/tunnel.js'),
    db: () => import('./registrars/db.js'),
    git: () => import('./registrars/git.js'),
    credential: () => import('./registrars/credential.js'),
    filesystem: () => import('./registrars/filesystem.js'),
    host: () => import('./registrars/host.js'),
    discord: () => import('./registrars/discord.js'),
    email: () => import('./registrars/email.js'),
    workspace: () => import('./registrars/workspace.js'),
    task: () => import('./registrars/task.js'),
    onboard: () => import('./registrars/onboard.js'),
    kit: () => import('./registrars/kit.js'),
    buildkite: () => import('./registrars/buildkite.js'),
};

export const COMMAND_TO_REGISTRAR = {
    backup: 'core',
    restore: 'core',
    sync: 'core',
    status: 'core',
    configure: 'core',
    version: 'core',
    update: 'core',
    docs: 'core',
    guide: 'core',
    rollback: 'core',
    uninstall: 'core',
    tunnel: 'tunnel',
    db: 'db',
    git: 'git',
    credential: 'credential',
    filesystem: 'filesystem',
    'fs-atlas': 'filesystem',
    host: 'host',
    discord: 'discord',
    email: 'email',
    workspace: 'workspace',
    task: 'task',
    onboard: 'onboard',
    kit: 'kit',
    dashboard: 'kit',
    buildkite: 'buildkite',
};

export async function loadRegistrar(program, name) {
    const loader = REGISTRAR_LOADERS[name];
    if (!loader) return;
    const mod = await loader();
    mod.register(program);
}

export async function loadRegistrarForCommand(program, command) {
    const name = COMMAND_TO_REGISTRAR[command];
    if (!name) return false;
    await loadRegistrar(program, name);
    return true;
}

export async function loadAllRegistrars(program) {
    for (const name of Object.keys(REGISTRAR_LOADERS)) {
        await loadRegistrar(program, name);
    }
}

export const WORKSPACE_SUBCOMMANDS = new Set([
    'list',
    'init',
    'remove',
    'status',
    'path',
    'worker',
    'resolve-cwd',
    'help',
]);

/** Rewrite `workspace <repo>` → `workspace path <repo>` for bare repo name lookups. */
export function normalizeWorkspaceArgv(argv) {
    const args = [...argv];
    const command = args[2];
    const next = args[3];

    if (command !== 'workspace' || !next || next.startsWith('-')) {
        return args;
    }
    if (WORKSPACE_SUBCOMMANDS.has(next) || args[4] !== undefined) {
        return args;
    }

    args.splice(3, 0, 'path');
    return args;
}

export function needsFullRegistrarTree() {
    const first = process.argv[2];
    return !first || first.startsWith('-') || first === 'help';
}
