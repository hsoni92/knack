#!/usr/bin/env node

import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createConsola } from 'consola';
import { rightAlign, leftAlign } from 'consola/utils';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const atlas = createConsola({ defaults: { tag: 'fs-atlas' } });

const SIZE_COL = 10;
const KIND_COL = 4;

/** Scan depth and timing (not exposed on CLI). */
const MAX_SCAN_DEPTH = 3;
const SCAN_TIMEOUT_MS = 3000;

// Size constants
const KB = 1024;
const MB = KB * 1024;
const GB = MB * 1024;

/** Only include paths at or above this size in the tree. */
const MIN_SIZE_THRESHOLD = 10 * MB;
/** Surface in the high-usage footer. */
const WARNING_SIZE_THRESHOLD = 500 * MB;
/** Label directories at or above this as critical in the footer. */
const CRITICAL_SIZE_THRESHOLD = 1 * GB;

const HIGH_USAGE_BREAKDOWN_LIMIT = 5;
const HIGH_USAGE_DIR_LIMIT = 12;
/** How many largest files `--cleanup` removes when no count is given. */
const DEFAULT_CLEANUP_COUNT = 5;
/** Concurrent filesystem operations per directory. */
const SCAN_CONCURRENCY = 32;

// Default directories to skip
const DEFAULT_SKIP_DIRS = new Set([
    '.Trash',
    '.DocumentRevisions-V100',
    '.Spotlight-V100',
    '.fseventsd',
    '.TemporaryItems',
    'node_modules',
    '.git',
    'Library',
    'Applications',
    '.orbstack',
    '.docker',
    'proc',
    'sys',
    'dev',
    'run'
]);

/**
 * Promise with timeout
 */
const withTimeout = (promise, timeoutMs = 5000) => {
    return Promise.race([
        promise,
        new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Operation timed out')), timeoutMs)
        )
    ]);
};

/** Map over an array with a concurrency cap. */
const mapLimit = async (items, limit, fn) => {
    const results = new Array(items.length);
    let index = 0;
    const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (index < items.length) {
            const i = index++;
            try {
                results[i] = await fn(items[i], i);
            } catch {
                results[i] = undefined;
            }
        }
    });
    await Promise.all(workers);
    return results;
};

/** Shared wall-clock budget: stops new work once `limitMs` has elapsed. */
const createBudget = (limitMs) => ({ startedAt: Date.now(), limitMs });
const budgetExhausted = (budget) =>
  budget != null && Date.now() - budget.startedAt >= budget.limitMs;

/**
 * Format bytes to human readable size
 */
const formatSize = (bytes) => {
    if (bytes === 0) return '0 B';
    if (bytes < KB) return `${bytes} B`;
    if (bytes < MB) return `${(bytes / KB).toFixed(2)} KB`;
    if (bytes < GB) return `${(bytes / MB).toFixed(2)} MB`;
    return `${(bytes / GB).toFixed(2)} GB`;
};

const kindLabel = (type) => (type === 'directory' ? 'dir' : 'file');

const entryLabel = (node) => {
    if (node.type === 'directory') {
        const suffix = node.hasMore ? '/ …' : '/';
        return `${node.name}${suffix}`;
    }
    return node.name;
};

const countNodes = (node) => {
    if (!node) return { directories: 0, files: 0 };
    let directories = node.type === 'directory' ? 1 : 0;
    let files = node.type === 'file' ? 1 : 0;
    for (const child of node.children || []) {
        const nested = countNodes(child);
        directories += nested.directories;
        files += nested.files;
    }
    return { directories, files };
};

/**
 * Get size of a file or directory with timeout protection.
 *
 * - Uses `lstat` and skips symlinks: `fs.stat` follows links, which walks
 *   symlink cycles (e.g. `/bin` -> `/usr/bin`) into runaway recursion and
 *   double-counts sizes.
 * - Honors a shared work `budget` so huge subtrees (`.cache`, `/usr`, ...)
 *   can't hang the process; once the budget is spent the rest is counted as 0.
 */
const getSize = async (itemPath, skipDirs = DEFAULT_SKIP_DIRS, timeout = 3000, budget = null) => {
    if (budgetExhausted(budget)) {
        return 0;
    }

    try {
        const stats = await withTimeout(fs.lstat(itemPath), timeout);

        if (stats.isSymbolicLink()) {
            return 0;
        }

        if (stats.isFile()) {
            return stats.size >= MIN_SIZE_THRESHOLD ? stats.size : 0;
        }

        if (stats.isDirectory()) {
            const items = await withTimeout(fs.readdir(itemPath), timeout);

            if (budgetExhausted(budget)) {
                return 0;
            }

            const sizes = await mapLimit(
                items.filter(item => !skipDirs.has(item)),
                SCAN_CONCURRENCY,
                async (item) => {
                    try {
                        return await getSize(path.join(itemPath, item), skipDirs, timeout, budget);
                    } catch {
                        return 0;
                    }
                }
            );

            return sizes.reduce((acc, size) => acc + (size || 0), 0);
        }

        return 0;
    } catch {
        return 0;
    }
};

/**
 * Build tree structure with sizes
 */
const buildTree = async (basePath, maxDepth = 3, currentDepth = 0, skipDirs = DEFAULT_SKIP_DIRS, timeout = 3000, budget = null) => {
    if (budgetExhausted(budget)) {
        return null;
    }

    try {
        const stats = await withTimeout(fs.lstat(basePath), timeout);
        const name = path.basename(basePath) || basePath;

        if (skipDirs.has(name) || stats.isSymbolicLink()) {
            return null;
        }

        if (stats.isFile()) {
            if (stats.size < MIN_SIZE_THRESHOLD) {
                return null;
            }
            return {
                name,
                type: 'file',
                size: stats.size,
                path: basePath,
                children: []
            };
        }

        if (stats.isDirectory()) {
            const items = await withTimeout(fs.readdir(basePath), timeout);
            let children = [];

            if (currentDepth < maxDepth && !budgetExhausted(budget)) {
                const results = await mapLimit(
                    items.filter(item => !skipDirs.has(item)),
                    SCAN_CONCURRENCY,
                    async (item) => {
                        try {
                            return await buildTree(
                                path.join(basePath, item),
                                maxDepth,
                                currentDepth + 1,
                                skipDirs,
                                timeout,
                                budget
                            );
                        } catch {
                            return null;
                        }
                    }
                );

                children = results
                    .filter(result => result != null)
                    .sort((a, b) => b.size - a.size);
            }

            const totalSize = children.length > 0
                ? children.reduce((acc, child) => acc + child.size, 0)
                : await getSize(basePath, skipDirs, timeout, budget);

            if (currentDepth > 0 && totalSize < MIN_SIZE_THRESHOLD && children.length === 0) {
                return null;
            }

            return {
                name,
                type: 'directory',
                size: totalSize,
                path: basePath,
                children,
                hasMore: currentDepth >= maxDepth && items.length > 0
            };
        }

        return null;
    } catch {
        return null;
    }
};

const usageTier = (bytes) => {
    if (bytes >= CRITICAL_SIZE_THRESHOLD) return 'critical';
    if (bytes >= WARNING_SIZE_THRESHOLD) return 'warning';
    return null;
};

const collectHighUsageDirs = (node, rootSize, rootPath) => {
    const dirs = [];

    const walk = (entry) => {
        if (entry.type !== 'directory') return;

        const tier = usageTier(entry.size);
        const isRoot = entry.path === rootPath;

        if (tier && !isRoot) {
            const children = (entry.children || [])
                .slice()
                .sort((a, b) => b.size - a.size)
                .slice(0, HIGH_USAGE_BREAKDOWN_LIMIT);

            dirs.push({
                path: entry.path,
                size: entry.size,
                tier,
                pctOfRoot: rootSize > 0 ? (entry.size / rootSize) * 100 : 0,
                breakdown: children.map((child) => ({
                    name: entryLabel(child),
                    type: child.type,
                    size: child.size,
                    pctOfDir: entry.size > 0 ? (child.size / entry.size) * 100 : 0,
                })),
                hasMoreChildren: (entry.children || []).length > HIGH_USAGE_BREAKDOWN_LIMIT,
            });
        }

        for (const child of entry.children || []) {
            walk(child);
        }
    };

    walk(node);
    return dirs
        .sort((a, b) => b.size - a.size)
        .slice(0, HIGH_USAGE_DIR_LIMIT);
};

const formatUsageLine = (size, pct, label, indent = '') => {
    const sizeCol = rightAlign(formatSize(size), SIZE_COL);
    const pctCol = rightAlign(`${pct.toFixed(0)}%`, 4);
    return `${indent}${sizeCol}  ${pctCol}  ${label}`;
};

const printHighUsageBreakdown = (dirs, rootPath, rootSize) => {
    if (dirs.length === 0) {
        atlas.box([
            'High usage',
            `No directories at or above ${formatSize(WARNING_SIZE_THRESHOLD)}.`,
        ].join('\n'));
        return;
    }

    const lines = [
        'High usage',
        `Root: ${rootPath} (${formatSize(rootSize)})`,
        `Critical ≥ ${formatSize(CRITICAL_SIZE_THRESHOLD)} · Warning ≥ ${formatSize(WARNING_SIZE_THRESHOLD)}`,
        '',
    ];

    for (const entry of dirs) {
        const tag = entry.tier === 'critical' ? 'critical' : 'warning';
        lines.push(`${tag}  ${formatUsageLine(entry.size, entry.pctOfRoot, `${entry.path}/`)}`);

        for (const child of entry.breakdown) {
            const kind = leftAlign(kindLabel(child.type), KIND_COL);
            lines.push(formatUsageLine(child.size, child.pctOfDir, `${kind}  ${child.name}`, '  '));
        }

        if (entry.hasMoreChildren) {
            lines.push('  …');
        }

        lines.push('');
    }

    const body = lines.join('\n').trimEnd();
    const hasCritical = dirs.some((entry) => entry.tier === 'critical');

    if (hasCritical) {
        atlas.error(body);
    } else {
        atlas.warn(body);
    }
};

/**
 * Silent scan that returns the raw tree + high-usage dirs as JSON, without
 * consola output. Shared by the REST route (`GET /fs-atlas/high-usage`).
 *
 * Options:
 * - `skipDirs`: extra dirs to skip (defaults to DEFAULT_SKIP_DIRS).
 * - `timeoutMs`: per-operation timeout (defaults to SCAN_TIMEOUT_MS).
 * - `budgetMs`: hard wall-clock budget for the whole scan; once spent, the
 *   remaining tree is counted as 0 so huge roots complete quickly.
 */
const scanHighUsage = async (basePath = '.', options = {}) => {
    const resolvedPath = path.resolve(basePath);
    const skipDirs = options.skipDirs ?? new Set(DEFAULT_SKIP_DIRS);
    const timeout = options.timeoutMs ?? SCAN_TIMEOUT_MS;
    const budget = options.budgetMs != null ? createBudget(options.budgetMs) : null;
    const startTime = Date.now();

    const tree = await buildTree(resolvedPath, MAX_SCAN_DEPTH, 0, skipDirs, timeout, budget);
    if (!tree) {
        throw new Error('Could not read the specified path.');
    }

    return {
        rootPath: resolvedPath,
        rootSize: tree.size,
        scannedAt: startTime,
        elapsedMs: Date.now() - startTime,
        budgeted: budget != null && Date.now() - budget.startedAt >= budget.limitMs,
        dirs: collectHighUsageDirs(tree, tree.size, resolvedPath),
    };
};

/**
 * Format tree object with human-readable sizes
 */
const formatTree = (node) => {
    if (!node) return null;

    const formatted = {
        name: node.name,
        type: node.type,
        size: node.size,
        sizeFormatted: formatSize(node.size),
        children: node.children?.map(child => formatTree(child)).filter(Boolean) || [],
    };

    if (node.hasMore !== undefined) {
        formatted.hasMore = node.hasMore;
    }

    return formatted;
};

const printScanSummary = (resolvedPath, { skipDirs, elapsedMs, tree }) => {
    const counts = countNodes(tree);
    const skipPreview = Array.from(skipDirs).slice(0, 4);
    const skipLine = skipDirs.size > 0
        ? `${skipPreview.join(', ')}${skipDirs.size > 4 ? ` (+${skipDirs.size - 4} more)` : ''}`
        : 'none';

    atlas.box([
        `Path: ${resolvedPath}`,
        `Depth: ${MAX_SCAN_DEPTH} · Timeout: ${SCAN_TIMEOUT_MS}ms`,
        `Counting: ≥ ${formatSize(MIN_SIZE_THRESHOLD)}`,
        `Skipped: ${skipLine}`,
        `Total: ${formatSize(tree.size)} · ${counts.directories} dirs · ${counts.files} files · ${elapsedMs}ms`,
    ].join('\n'));
};

/**
 * Count for `--cleanup`. `true` / empty means the default. Non-integers throw.
 */
const parseCleanupCount = (value) => {
    if (value === true || value == null || value === '') return DEFAULT_CLEANUP_COUNT;
    const count = Number(value);
    if (!Number.isInteger(count) || count < 1) {
        throw new Error('Cleanup count must be a positive integer.');
    }
    return count;
};

/** True when `candidate` is `root` or a path inside it. */
const isInsideRoot = (root, candidate) => {
    const relative = path.relative(root, candidate);
    return relative === ''
        || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
};

/** Keep `top` sorted largest-first and capped at `limit`. Synchronous; safe across async walks. */
const considerLargest = (top, limit, file) => {
    if (file.size <= 0) return;
    if (top.length < limit) {
        top.push(file);
        top.sort((a, b) => b.size - a.size);
        return;
    }
    if (file.size > top[top.length - 1].size) {
        top[top.length - 1] = file;
        top.sort((a, b) => b.size - a.size);
    }
};

/**
 * Walk `basePath` (no depth cap) and return the largest regular files.
 * Symlinks are skipped so a link cannot delete or count a file outside the root.
 */
const findLargestFiles = async (basePath, { limit, skipDirs, timeout, budget }) => {
    let rootStats;
    try {
        rootStats = await withTimeout(fs.lstat(basePath), timeout);
    } catch (err) {
        if (err?.message === 'Operation timed out') throw err;
        throw new Error('Could not read the specified path.');
    }
    if (rootStats.isSymbolicLink()) {
        throw new Error('Could not read the specified path.');
    }

    const top = [];

    const walk = async (itemPath) => {
        if (budgetExhausted(budget)) return;

        let stats;
        try {
            stats = await withTimeout(fs.lstat(itemPath), timeout);
        } catch {
            return;
        }
        if (stats.isSymbolicLink()) return;

        if (stats.isFile()) {
            considerLargest(top, limit, {
                name: path.basename(itemPath),
                path: itemPath,
                size: stats.size,
            });
            return;
        }

        if (!stats.isDirectory()) return;

        let items;
        try {
            items = await withTimeout(fs.readdir(itemPath), timeout);
        } catch {
            return;
        }
        if (budgetExhausted(budget)) return;

        await mapLimit(
            items.filter(item => !skipDirs.has(item)),
            SCAN_CONCURRENCY,
            async (item) => {
                await walk(path.join(itemPath, item));
            }
        );
    };

    await walk(basePath);
    return top;
};

const deleteFiles = async (root, files) => {
    const deleted = [];
    const errors = [];
    let freedBytes = 0;

    for (const file of files) {
        const resolved = path.resolve(file.path);
        if (!isInsideRoot(root, resolved)) {
            errors.push({ path: file.path, error: 'Path is outside the scan root.' });
            continue;
        }

        try {
            const stats = await fs.lstat(resolved);
            if (!stats.isFile()) {
                errors.push({ path: resolved, error: 'Not a regular file.' });
                continue;
            }
            await fs.unlink(resolved);
            deleted.push({ name: path.basename(resolved), path: resolved, size: stats.size });
            freedBytes += stats.size;
        } catch (err) {
            errors.push({ path: resolved, error: err.message || String(err) });
        }
    }

    return { deleted, errors, freedBytes };
};

/**
 * Find the largest files under `basePath` and delete them.
 *
 * Options:
 * - `limit`: how many files to remove (`true` or omitted → DEFAULT_CLEANUP_COUNT).
 * - `yes`: delete without asking.
 * - `confirm(files, freedLabel)`: called when `yes` is not set; return true to delete.
 * - `skipDirs`, `timeoutMs`, `budgetMs`: same scan controls as the tree scan.
 *
 * With neither `yes` nor a confirming callback, nothing is deleted.
 */
const cleanupLargestFiles = async (basePath = '.', options = {}) => {
    const resolvedPath = path.resolve(basePath);
    const skipDirs = options.skipDirs ?? new Set(DEFAULT_SKIP_DIRS);
    const limit = parseCleanupCount(options.limit);
    const timeout = options.timeoutMs ?? SCAN_TIMEOUT_MS;
    const budget = options.budgetMs != null ? createBudget(options.budgetMs) : null;

    atlas.start(`Finding largest files in ${resolvedPath}`);
    const files = await findLargestFiles(resolvedPath, { limit, skipDirs, timeout, budget });

    if (files.length === 0) {
        atlas.info('No files to clean up.');
        return {
            rootPath: resolvedPath,
            files: [],
            deleted: [],
            errors: [],
            freedBytes: 0,
            cancelled: false,
        };
    }

    const freedLabel = formatSize(files.reduce((sum, file) => sum + file.size, 0));
    atlas.box([
        `Largest files (${files.length}, ${freedLabel})`,
        ...files.map((file, index) => `${index + 1}. ${rightAlign(formatSize(file.size), SIZE_COL)}  ${file.path}`),
    ].join('\n'));

    let proceed = options.yes === true;
    if (!proceed && typeof options.confirm === 'function') {
        proceed = await options.confirm(files, freedLabel);
    }

    if (!proceed) {
        atlas.info('Cleanup cancelled.');
        return {
            rootPath: resolvedPath,
            files,
            deleted: [],
            errors: [],
            freedBytes: 0,
            cancelled: true,
        };
    }

    const { deleted, errors, freedBytes } = await deleteFiles(resolvedPath, files);
    if (deleted.length > 0) {
        atlas.success(`Removed ${deleted.length} file(s), freed ${formatSize(freedBytes)}.`);
    }
    for (const error of errors) {
        atlas.error(`${error.path}: ${error.error}`);
    }

    return {
        rootPath: resolvedPath,
        files,
        deleted,
        errors,
        freedBytes,
        cancelled: false,
    };
};

/**
 * Parse command line arguments
 */
const parseArgs = (args) => {
    let basePath = '.';
    let skipDirs = new Set(DEFAULT_SKIP_DIRS);
    let cleanup = null;
    let yes = false;

    for (let i = 0; i < args.length; i++) {
        if (['-s', '--skip'].includes(args[i])) {
            const customSkip = args[i + 1].split(',').map(s => s.trim());
            skipDirs = new Set([...DEFAULT_SKIP_DIRS, ...customSkip]);
            i++;
        } else if (args[i] === '--no-skip') {
            skipDirs = new Set();
        } else if (args[i] === '--cleanup' || args[i].startsWith('--cleanup=')) {
            const inline = args[i].startsWith('--cleanup=') ? args[i].slice('--cleanup='.length) : null;
            const next = inline == null ? args[i + 1] : inline;
            if (inline == null && next != null && /^\d+$/.test(next)) {
                cleanup = next;
                i++;
            } else {
                cleanup = inline ?? true;
            }
        } else if (args[i] === '-y' || args[i] === '--yes') {
            yes = true;
        } else if (!args[i].startsWith('-')) {
            basePath = args[i];
        }
    }

    return { basePath: path.resolve(basePath), skipDirs, cleanup, yes };
};

/**
 * Scan and render a directory tree (shared by CLI and knack fs-atlas tree).
 */
const displayAtlasTree = async (basePath = '.', options = {}) => {
    const resolvedPath = path.resolve(basePath);
    const skipDirs = options.skipDirs ?? new Set(DEFAULT_SKIP_DIRS);

    atlas.start(`Scanning ${resolvedPath}`);
    const startTime = Date.now();

    const tree = await buildTree(resolvedPath, MAX_SCAN_DEPTH, 0, skipDirs, SCAN_TIMEOUT_MS);
    const elapsedMs = Date.now() - startTime;

    if (!tree) {
        atlas.fail('Could not read the specified path.');
        throw new Error('Could not read the specified path.');
    }

    atlas.success(`Indexed in ${elapsedMs}ms`);
    printScanSummary(resolvedPath, { skipDirs, elapsedMs, tree });

    const highUsageDirs = collectHighUsageDirs(tree, tree.size, resolvedPath);
    printHighUsageBreakdown(highUsageDirs, resolvedPath, tree.size);

    return formatTree(tree);
};

const printHelp = () => {
    atlas.box([
        'Usage: fs-atlas [path] [options]',
        '',
        `Counts paths ≥ ${formatSize(MIN_SIZE_THRESHOLD)}; lists high-usage dirs (≥ ${formatSize(WARNING_SIZE_THRESHOLD)}) below.`,
        '',
        'Options:',
        '  -s, --skip <dirs>   Extra dirs to skip (comma-separated)',
        '  --no-skip           Don\'t skip default directories (may hang)',
        '  --cleanup [count]   Delete the largest files (default 5). Asks first.',
        '  -y, --yes           Skip the cleanup confirmation prompt',
        '  -h, --help          Show this help',
        '',
        'Examples:',
        '  fs-atlas .',
        '  fs-atlas ~/Projects',
        '  fs-atlas /path --skip Downloads,Music',
        '  fs-atlas ~/Downloads --cleanup',
        '  fs-atlas ~/Downloads --cleanup 10 --yes',
    ].join('\n'));
};

/**
 * Main function
 */
const main = async () => {
    const args = process.argv.slice(2);

    if (args.includes('-h') || args.includes('--help')) {
        printHelp();
        process.exit(0);
    }

    const { basePath, skipDirs, cleanup, yes } = parseArgs(args);

    try {
        if (cleanup != null) {
            const { confirm } = await import('@inquirer/prompts');
            await cleanupLargestFiles(basePath, {
                skipDirs,
                limit: cleanup,
                yes,
                confirm: async (files, freedLabel) => confirm({
                    message: `Delete ${files.length} largest file(s) (${freedLabel})?`,
                    default: false,
                }, { output: process.stderr }),
            });
        } else {
            await displayAtlasTree(basePath, { skipDirs });
        }
    } catch (err) {
        atlas.error(err.message || err);
        process.exit(1);
    }
};

if (import.meta.url === `file://${process.argv[1]}`) {
    main().catch((err) => {
        atlas.error(err);
        process.exit(1);
    });
}

export {
    buildTree,
    formatSize,
    formatTree,
    getSize,
    withTimeout,
    DEFAULT_SKIP_DIRS,
    MAX_SCAN_DEPTH,
    SCAN_TIMEOUT_MS,
    MIN_SIZE_THRESHOLD,
    WARNING_SIZE_THRESHOLD,
    CRITICAL_SIZE_THRESHOLD,
    collectHighUsageDirs,
    displayAtlasTree,
    scanHighUsage,
    parseCleanupCount,
    findLargestFiles,
    cleanupLargestFiles,
    DEFAULT_CLEANUP_COUNT,
};
