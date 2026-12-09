/**
 * Row shaping for branded `printCliListPanel` tables.
 */

export const WORKSPACE_LIST_COLUMNS = {
  columns: [
    { width: 18 },
    { width: 22 },
    { width: 14 },
    { width: 8 },
    { width: 6 },
  ],
};

export const WORKER_LIST_COLUMNS = {
  columns: [
    { width: 14 },
    { width: 20 },
    { width: 12 },
    { width: 28 },
    { width: 6 },
    { width: 6 },
    { width: 6 },
  ],
};

export const WORKER_REPO_LIST_COLUMNS = {
  columns: [
    { width: 20 },
    { width: 12 },
    { width: 28 },
    { width: 6 },
    { width: 6 },
    { width: 6 },
  ],
};

export function workspaceTableRows(rows) {
  return rows.map((r) => ({
    Repo: r.repo,
    Directory: r.mapDir,
    Branch: r.branch,
    Workers: String(r.workers ?? 0),
    Dirty: r.dirty ? '●' : '',
  }));
}

export function workerTableRows(rows, { includeRepo = false } = {}) {
  return rows.map((r) => {
    const base = {
      Slug: r.slug,
      Kind: r.kind ?? '—',
      Branch: r.branch ?? '—',
      Dirty: r.dirty ? '●' : '',
      Ahead: r.ahead ? `+${r.ahead}` : '',
      Behind: r.behind ? `-${r.behind}` : '',
    };
    if (includeRepo) {
      return { Repo: r.repo, ...base };
    }
    return base;
  });
}

export function gitCredentialTableRows(credentials) {
  return credentials.map((c) => ({
    Name: c.name ?? '—',
    Username: c.username ?? '—',
    ID: c.id ? String(c.id).slice(0, 8) : '—',
  }));
}

export const GIT_CREDENTIAL_LIST_COLUMNS = {
  columns: [{ width: 20 }, { width: 24 }, { width: 10 }],
};

export function gitMapTableRows(entries) {
  return entries.map((entry) => {
    const repos = Array.isArray(entry.repositories) ? entry.repositories : [];
    const labels = repos
      .map((raw) => {
        if (typeof raw === 'string') return raw;
        return raw?.url ?? '';
      })
      .filter(Boolean);
    const summary =
      labels.length === 0
        ? '—'
        : labels.length === 1
          ? labels[0]
          : `${labels.length} repos`;
    return {
      Directory: entry.directory ?? '—',
      Credential: entry.git_credential_ref ?? '—',
      Repos: summary,
    };
  });
}

export const GIT_MAP_LIST_COLUMNS = {
  columns: [{ width: 28 }, { width: 18 }, { width: 36 }],
};

export function hostTableRows(hosts) {
  return hosts.map((h) => ({
    Name: h.name ?? '—',
    Host: h.host ?? '—',
    User: h.username ?? '—',
    Profiles: String(Array.isArray(h.portforwards) ? h.portforwards.length : 0),
  }));
}

export const HOST_LIST_COLUMNS = {
  columns: [{ width: 18 }, { width: 28 }, { width: 14 }, { width: 10 }],
};