/**
 * Domain-specific catalog entries for knack list commands (no fixed-width tables).
 */
import {
  gitMapRepoUrl,
  gitMapRepoBaseBranch,
  normalizeGitMapRepository,
} from '../managers/gitManager.js';

/**
 * @typedef {'item' | 'section' | 'hint'} CatalogEntryType
 * @typedef {{ label: string, tone?: 'ok'|'warn'|'err'|'info'|'dim' }} CatalogBadge
 * @typedef {{
 *   type?: CatalogEntryType,
 *   id?: string,
 *   title?: string,
 *   meta?: string,
 *   badge?: CatalogBadge,
 *   lines?: string[],
 *   children?: CatalogEntry[],
 * }} CatalogEntry
 */

function gitSyncLine({ dirty, ahead, behind }) {
  const parts = [];
  if (dirty) parts.push('uncommitted changes');
  if (ahead) parts.push(`ahead +${ahead}`);
  if (behind) parts.push(`behind −${behind}`);
  if (!parts.length) return 'clean · in sync';
  return parts.join(' · ');
}

/** @param {Awaited<ReturnType<import('../managers/workspaceManager.js').WorkspaceManager['listWithWorkers']>>} groups */
export function workspaceTreeCatalog(groups) {
  /** @type {CatalogEntry[]} */
  const entries = [];
  for (const { workspace: ws, workers } of groups) {
    entries.push({
      type: 'item',
      id: ws.repo,
      title: ws.repo,
      meta: `${ws.branch} · ${workers.length ? `${workers.length} worker${workers.length === 1 ? '' : 's'}` : 'no workers'}`,
      badge: ws.dirty ? { label: 'dirty', tone: 'warn' } : { label: 'clean', tone: 'dim' },
      lines: [`map ${ws.mapDir}`, 'main clone'],
      children: workers.map((w) => ({
        type: 'item',
        id: `${ws.repo}:${w.slug}`,
        title: w.slug,
        meta: [w.kind, w.branch].filter(Boolean).join(' · '),
        badge: w.dirty ? { label: 'dirty', tone: 'warn' } : undefined,
        lines: [gitSyncLine(w), `knack workspace worker · ${ws.repo} ${w.slug}`],
      })),
    });
    if (workers.length === 0) {
      entries[entries.length - 1].children = [
        {
          type: 'hint',
          lines: [`knack workspace worker add ${ws.repo} <slug>`],
        },
      ];
    }
  }
  return entries;
}

/** @param {Awaited<ReturnType<import('../managers/workspaceManager.js').WorkspaceManager['listForTable']>>} rows */
export function workspaceFlatCatalog(rows) {
  return rows.map((ws) => ({
    type: 'item',
    id: ws.repo,
    title: ws.repo,
    meta: `${ws.branch} · ${ws.workers ?? 0} workers`,
    badge: ws.dirty ? { label: 'dirty', tone: 'warn' } : undefined,
    lines: [`map ${ws.mapDir}`],
  }));
}

/** @param {Awaited<ReturnType<import('../managers/workspaceManager.js').WorkspaceManager['listWorkersForTable']>>} rows */
export function workersForRepoCatalog(rows) {
  if (!rows.length) return [];
  return rows.map((w) => ({
    type: 'item',
    id: w.slug,
    title: w.slug,
    meta: [w.kind, w.branch].filter(Boolean).join(' · '),
    badge: w.dirty ? { label: 'dirty', tone: 'warn' } : undefined,
    lines: [gitSyncLine(w)],
  }));
}

/** @param {Awaited<ReturnType<import('../managers/workspaceManager.js').WorkspaceManager['listAllWorkersForTable']>>} rows */
export function allWorkersCatalog(rows) {
  /** @type {CatalogEntry[]} */
  const entries = [];
  const byRepo = new Map();
  for (const row of rows) {
    const list = byRepo.get(row.repo) ?? [];
    list.push(row);
    byRepo.set(row.repo, list);
  }
  for (const repo of [...byRepo.keys()].sort()) {
    entries.push({ type: 'section', title: repo });
    for (const w of byRepo.get(repo)) {
      entries.push({
        type: 'item',
        id: `${repo}:${w.slug}`,
        title: w.slug,
        meta: [w.kind, w.branch].filter(Boolean).join(' · '),
        badge: w.dirty ? { label: 'dirty', tone: 'warn' } : undefined,
        lines: [gitSyncLine(w)],
      });
    }
  }
  return entries;
}

export function gitCredentialCatalog(credentials) {
  return credentials.map((c) => ({
    type: 'item',
    id: c.id,
    title: c.name ?? '—',
    meta: c.username ? `@${c.username}` : undefined,
    lines: c.id ? [`id ${c.id}`] : [],
  }));
}

export function gitMapCatalog(entries) {
  return entries.map((entry) => {
    const repos = Array.isArray(entry.repositories) ? entry.repositories : [];
    return {
      type: 'item',
      id: entry.id,
      title: entry.directory ?? '—',
      meta: entry.git_credential_ref ? `credential · ${entry.git_credential_ref}` : undefined,
      lines: repos.length
        ? repos.map((raw) => {
            const norm = normalizeGitMapRepository(raw);
            const url = gitMapRepoUrl(raw) || norm.url;
            const base = gitMapRepoBaseBranch(raw);
            return `${url}  ·  base ${base}`;
          })
        : ['no repositories configured'],
    };
  });
}

export function hostCatalog(hosts) {
  return hosts.map((h) => {
    const profiles = Array.isArray(h.portforwards) ? h.portforwards.length : 0;
    return {
      type: 'item',
      id: h.uuid ?? h.name,
      title: h.name ?? '—',
      meta: `${h.username ?? '—'}@${h.host ?? '—'}`,
      lines: [
        profiles
          ? `${profiles} portforward profile${profiles === 1 ? '' : 's'}`
          : 'no portforward profiles',
      ],
    };
  });
}