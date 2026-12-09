/**
 * Premium Knack CLI panels (rounded card + optional table). Uses knack-brand colors.
 */
import stripAnsi from 'strip-ansi';
import { getTerminalBrand } from './knack-brand.js';
const INSET = '   ';
const DEFAULT_MIN_INNER = 56;
const DEFAULT_LABEL_W = 14;
const COL_GAP = '  ';

function repeat(char, count) {
  return char.repeat(Math.max(0, count));
}

function visibleLength(value) {
  return stripAnsi(String(value ?? '')).length;
}

function padVisible(value, width) {
  const str = String(value ?? '');
  const vis = visibleLength(str);
  const pad = Math.max(0, width - vis);
  return `${str}${' '.repeat(pad)}`;
}

export function isBlankRow(row) {
  if (!row || typeof row !== 'object') return false;
  return Object.values(row).every((v) => String(v ?? '').trim() === '');
}

function cellVisibleWidth(value) {
  const lines = String(value ?? '').split('\n');
  let max = 0;
  for (const line of lines) {
    max = Math.max(max, visibleLength(line));
  }
  return max;
}

function resolveColumnWidths(headers, rows, columnsLayout) {
  const layout = columnsLayout || {};
  const defaultWidth = layout.columnDefault?.width ?? 20;
  const layoutCols = layout.columns;
  return headers.map((header, index) => {
    let w = visibleLength(header);
    for (const row of rows) {
      w = Math.max(w, cellVisibleWidth(row[header]));
    }
    const configured =
      Array.isArray(layoutCols) ? layoutCols[index]?.width : layoutCols?.[header]?.width;
    if (configured != null) {
      return Math.max(4, configured);
    }
    return Math.max(w, Math.min(defaultWidth, 42));
  });
}

function truncateVisible(value, width) {
  const str = String(value ?? '');
  const vis = stripAnsi(str);
  if (vis.length <= width) return str;
  if (width <= 1) return '…';
  return `${vis.slice(0, width - 1)}…`;
}

/**
 * @param {Record<string, unknown>[]} data
 * @param {import('../common.js').tableRender columns layout} [columnsLayout]
 */
export function buildPanelTableRows(data, columnsLayout, brand) {
  const c = brand.ansi;
  const reset = brand.reset;
  const rows = (data || []).filter((row) => !isBlankRow(row));
  if (!rows.length) {
    return { plain: [], colored: [], itemCount: 0 };
  }

  const headers = Object.keys(rows[0]);
  const layoutRoot = columnsLayout?.columns ? columnsLayout : { columns: columnsLayout };
  const widths = resolveColumnWidths(headers, rows, layoutRoot);
  const plain = [];
  const colored = [];

  const formatRow = (cells, { header = false } = {}) => {
    const parts = cells.map((cell, i) => padVisible(truncateVisible(cell, widths[i]), widths[i]));
    const line = `${INSET}${parts.join(COL_GAP)}`;
    if (header) {
      const coloredCells = cells.map((cell, i) => {
        const visible = stripAnsi(truncateVisible(cell, widths[i]));
        const padded = visible + ' '.repeat(Math.max(0, widths[i] - visible.length));
        return `${c.dim}${padded}${reset}`;
      });
      return {
        plain: line,
        colored: `${INSET}${coloredCells.join(COL_GAP)}`,
      };
    }
    const coloredCells = cells.map((cell, i) => {
      const t = truncateVisible(cell, widths[i]);
      const pad = Math.max(0, widths[i] - visibleLength(t));
      return `${c.text}${t}${reset}${' '.repeat(pad)}`;
    });
    return {
      plain: line,
      colored: `${INSET}${coloredCells.join(COL_GAP)}`,
    };
  };

  const headerRow = formatRow(headers, { header: true });
  plain.push(headerRow.plain);
  colored.push(headerRow.colored);

  for (const row of rows) {
    const splitCells = headers.map((h) => String(row[h] ?? '').split('\n'));
    const maxLines = Math.max(1, ...splitCells.map((lines) => lines.length));
    const middleIdx = Math.floor(maxLines / 2);

    for (let li = 0; li < maxLines; li++) {
      const cells = headers.map((h, colIdx) => {
        const lines = splitCells[colIdx];
        if (lines.length > 1) {
          return lines[li] ?? '';
        }
        return li === middleIdx ? row[h] ?? '' : '';
      });
      const formatted = formatRow(cells);
      plain.push(formatted.plain);
      colored.push(formatted.colored);
    }
  }

  return { plain, colored, itemCount: rows.length };
}

/**
 * @typedef {'ok'|'muted'|'accent'} CliBulletTone
 */

/**
 * @param {{
 *   tag: string,
 *   title?: string,
 *   hero?: { lead?: string, accent?: string, trail?: string },
 *   subtitle?: string,
 *   fields?: Array<{ label: string, value: string, dim?: boolean }>,
 *   bullets?: Array<{ tone?: CliBulletTone, text: string }>,
 *   table?: { data: Record<string, unknown>[], columns?: object },
 *   footer?: string,
 *   minWidth?: number,
 *   palette?: string,
 *   noColor?: boolean,
 * }} config
 */
export function formatCliPanel(config) {
  const brand = getTerminalBrand({ palette: config.palette, noColor: config.noColor });
  const { ansi: c, reset } = brand;
  const minWidth = config.minWidth ?? DEFAULT_MIN_INNER;
  const labelW = DEFAULT_LABEL_W;

  const body = [];

  const push = (plain, colored) => {
    body.push({ plain, colored: colored ?? plain });
  };

  if (config.title) {
    push(`${INSET}${config.title}`, `${INSET}${c.title}${config.title}${reset}`);
  }

  if (config.hero) {
    const { lead = '', accent = '', trail = '' } = config.hero;
    const plain = `${INSET}${lead}${accent}${trail}`.replace(/\s+$/, '');
    const colored = `${INSET}${lead}${accent ? `${c.accent}${accent}${reset}` : ''}${trail ? `${c.dim}${trail}${reset}` : ''}`;
    push(plain, colored);
  }

  if (config.subtitle) {
    push(`${INSET}${config.subtitle}`, `${INSET}${c.dim}${config.subtitle}${reset}`);
  }

  if (config.fields?.length) {
    push('', '');
    for (const field of config.fields) {
      const lab = field.label.padEnd(labelW);
      const value = field.value ?? '—';
      const valuePlain = String(value);
      const dim = field.dim || valuePlain === '—';
      const valueColored = dim
        ? `${c.dim}${valuePlain}${reset}`
        : `${c.text}${valuePlain}${reset}`;
      push(
        `${INSET}${lab}${COL_GAP}${valuePlain}`,
        `${INSET}${c.dim}${lab}${reset}${COL_GAP}${valueColored}`,
      );
    }
  }

  let tableBlock = { plain: [], colored: [], itemCount: 0 };
  if (config.table?.data?.length) {
    tableBlock = buildPanelTableRows(config.table.data, config.table.columns, brand);
  }

  const dividerRow = () => {
    push('__DIVIDER__', '__DIVIDER__');
  };

  const hasFields = Boolean(config.fields?.length);
  const hasTable = tableBlock.plain.length > 0;
  const hasBullets = Boolean(config.bullets?.length);

  if (hasTable) {
    push('', '');
    if (hasFields) {
      dividerRow();
      push('', '');
    }
    for (let i = 0; i < tableBlock.plain.length; i++) {
      push(tableBlock.plain[i], tableBlock.colored[i]);
    }
  }

  if (hasBullets) {
    push('', '');
    if (hasFields || hasTable) {
      dividerRow();
      push('', '');
    }
    for (const bullet of config.bullets) {
      let dot = c.ok;
      let textC = c.text;
      if (bullet.tone === 'muted') {
        dot = c.muted;
        textC = c.dim;
      } else if (bullet.tone === 'accent') {
        dot = c.accentAlt;
        textC = c.text;
      }
      const plain = `${INSET}●  ${bullet.text}`;
      push(plain, `${INSET}${dot}●${reset}  ${textC}${bullet.text}${reset}`);
    }
  }

  if (config.footer) {
    push('', '');
    push(`${INSET}${config.footer}`, `${INSET}${c.muted}${config.footer}${reset}`);
  }

  let inner = minWidth;
  for (const line of body) {
    if (line.plain === '__DIVIDER__') continue;
    inner = Math.max(inner, visibleLength(line.plain), visibleLength(line.colored));
  }

  const tag = config.tag || 'knack';
  const topPrefixLen = 2 + tag.length + 1;
  const dashes = repeat('─', Math.max(4, inner - topPrefixLen));

  const rowLine = (plain, colored) => {
    const contentWidth = Math.max(visibleLength(plain), visibleLength(colored));
    const pad = Math.max(0, inner - contentWidth);
    return `  ${c.border}│${reset}${colored}${reset}${' '.repeat(pad)}${c.border}│${reset}`;
  };

  const dividerPlain = `${INSET}${repeat('─', Math.max(8, inner - INSET.length * 2))}`;
  const dividerColored = `${INSET}${c.border}${repeat('─', Math.max(8, inner - INSET.length * 2))}${reset}`;

  const out = [
    '',
    `  ${c.border}╭─ ${c.accent}${tag}${reset}${c.border} ${dashes}╮${reset}`,
    rowLine('', ''),
  ];

  for (const line of body) {
    if (line.plain === '__DIVIDER__') {
      out.push(rowLine(dividerPlain, dividerColored));
      continue;
    }
    out.push(rowLine(line.plain, line.colored));
  }

  out.push(rowLine('', ''));
  out.push(`  ${c.border}╰${repeat('─', inner)}╯${reset}`, '');
  return out.join('\n');
}

/** Update summary card (knack update). */
export function formatUpdatePanel({
  branch,
  osName,
  userName,
  build,
  when,
  fsState,
  palette,
  noColor,
}) {
  const fsText =
    fsState === 'skipped' ? 'Filesystem restore skipped (backup not configured)' : 'Filesystem restored from backup';
  const fsTone = fsState === 'skipped' ? 'muted' : 'ok';

  return formatCliPanel({
    tag: 'update',
    title: 'Update complete',
    hero: { accent: build, trail: `   ·   ${when}` },
    fields: [
      { label: 'Branch', value: branch },
      { label: 'System', value: osName },
      {
        label: 'User',
        value: userName?.trim() ? userName.trim() : '—',
        dim: !userName?.trim(),
      },
    ],
    bullets: [
      { tone: 'ok', text: 'Source synced with origin' },
      { tone: 'ok', text: 'Dependencies refreshed' },
      { tone: fsTone, text: fsText },
      { tone: 'ok', text: 'Configuration validated' },
    ],
    palette,
    noColor,
  });
}

export function formatBackupPanel({ remotePath, when, bytesLabel, palette, noColor }) {
  return formatCliPanel({
    tag: 'backup',
    title: 'Backup pushed',
    hero: { accent: remotePath || 'knack-appliance', trail: when ? `   ·   ${when}` : '' },
    bullets: [
      { tone: 'ok', text: 'Filesystem archived and encrypted' },
      { tone: 'ok', text: 'Remote repository updated' },
      ...(bytesLabel ? [{ tone: 'muted', text: `Archive size: ${bytesLabel}` }] : []),
    ],
    palette,
    noColor,
  });
}

export function formatRestorePanel({ targetDir, palette, noColor }) {
  return formatCliPanel({
    tag: 'restore',
    title: 'Restore complete',
    hero: { accent: targetDir },
    bullets: [
      { tone: 'ok', text: 'Downloaded encrypted backup' },
      { tone: 'ok', text: 'Decrypted and extracted appliance filesystem' },
    ],
    palette,
    noColor,
  });
}

export function formatSyncStatusPanel(status, { palette, noColor } = {}) {
  const short = (hash) => (hash ? hash.slice(0, 7) : '—');
  const when = (iso) => (iso ? new Date(iso).toLocaleString() : 'never');
  const mark = (ok) => (ok ? '✓' : '✗');
  const fsLabel = {
    clean: 'clean (matches last sync)',
    changed: 'changed since last sync',
    unknown: 'unknown (no sync record)',
  }[status.filesystem.state];

  const fields = [
    {
      label: 'Account',
      value: status.account.username ? `${status.account.username} · ${status.account.repo}` : 'not configured',
    },
    { label: 'Machine', value: status.account.machine },
    { label: 'Filesystem', value: fsLabel },
    {
      label: 'Last sync',
      value: status.lastSync
        ? `${when(status.lastSync.syncedAt)} · ${short(status.lastSync.baseCommit)} · ${status.lastSync.machine ?? '—'}`
        : 'never',
    },
    {
      label: 'Auto-sync',
      value: status.autoSync.enabled
        ? `every ${status.autoSync.intervalMinutes} min · last check ${when(status.autoSync.lastCheckAt)}`
        : 'disabled (KNACK_NO_AUTO_SYNC=1)',
    },
    {
      label: 'Credentials',
      value: `token ${mark(status.credentials.backupToken)} · encryption key ${mark(status.credentials.encryptionKey)}`,
    },
    { label: 'Install dir', value: status.paths.installDir, dim: true },
    { label: 'Filesystem', value: status.paths.filesystem, dim: true },
    { label: 'Sync state', value: status.paths.syncState, dim: true },
  ];

  const verdictTone = status.action === 'current' ? 'ok' : status.action ? 'accent' : 'muted';
  const bullets = [{ tone: verdictTone, text: status.verdict || 'Unknown' }];
  if (status.remote?.error) {
    bullets.push({ tone: 'muted', text: `Remote: ${status.remote.error}` });
  }

  const history = status.remote?.history ?? [];
  const lastHash = status.lastSync?.baseCommit;
  const table = history.length
    ? {
        data: history.map((entry) => ({
          When: entry.date ? new Date(entry.date).toLocaleString() : '—',
          Machine: entry.host ?? entry.author ?? '—',
          Commit: short(entry.hash),
          Here: entry.hash === lastHash ? '◀ this machine' : '',
        })),
      }
    : undefined;

  return formatCliPanel({
    tag: 'status',
    title: 'Appliance sync',
    subtitle: status.account.username ? `${status.account.username} · knack-appliance` : undefined,
    fields,
    bullets,
    table,
    palette,
    noColor,
  });
}

export function formatErrorPanel({ tag = 'knack', title, message, hints = [], palette, noColor }) {
  return formatCliPanel({
    tag,
    title,
    subtitle: message,
    bullets: hints.map((text) => ({ tone: 'muted', text })),
    palette,
    noColor,
  });
}

/**
 * List/table view inside a panel.
 * @param {{
 *   tag: string,
 *   title: string,
 *   subtitle?: string,
 *   data: Record<string, unknown>[],
 *   columns?: object,
 *   emptyMessage?: string,
 * }} options
 */
export function formatCliListPanel(options) {
  const data = (options.data || []).filter((row) => !isBlankRow(row));
  if (!data.length) {
    return formatCliPanel({
      tag: options.tag,
      title: options.title,
      subtitle: options.subtitle,
      bullets: [{ tone: 'muted', text: options.emptyMessage || 'No items to show.' }],
    });
  }

  const countLine =
    options.subtitle ||
    `Showing ${data.length} item${data.length === 1 ? '' : 's'}`;

  return formatCliPanel({
    tag: options.tag,
    title: options.title,
    subtitle: countLine,
    table: { data, columns: options.columns },
    footer: options.footer,
  });
}

export function printCliListPanel(options) {
  // Fixed-width tables use the ANSI panel builder so columns stay aligned (Ink wraps
  // pre-formatted rows inside bordered layouts). TTY and non-TTY share the same look.
  process.stdout.write(formatCliListPanel(options));
}

export function printCliPanel(config) {
  process.stdout.write(formatCliPanel(config));
}
