import { getTerminalBrand } from '../../theme/knack-brand.js';

/**
 * @param {import('./collect-commands.js').GuideEntry[]} entries
 */
export function buildGuidePage(entries) {
  const brand = getTerminalBrand();
  const { accent, accentAlt, text, title, dim, border, muted, ok } = brand.hex;
  const safeJson = JSON.stringify(entries).replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Knack · Command guide</title>
  <style>
    :root {
      --accent: ${accent};
      --accent-alt: ${accentAlt};
      --text: ${text};
      --title: ${title};
      --dim: ${dim};
      --border: ${border};
      --muted: ${muted};
      --ok: ${ok};
      --bg: #0c0a12;
      --bg-elevated: #14101c;
      --bg-hover: #1c1726;
      --radius: 12px;
      --shadow: 0 24px 80px rgba(0,0,0,.45);
      font-family: "Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      color: var(--text);
      background:
        radial-gradient(ellipse 80% 50% at 20% -10%, color-mix(in srgb, var(--accent) 28%, transparent), transparent),
        radial-gradient(ellipse 60% 40% at 100% 0%, color-mix(in srgb, var(--accent-alt) 22%, transparent), transparent),
        var(--bg);
    }
    .shell {
      max-width: 1200px;
      margin: 0 auto;
      padding: 2rem 1.25rem 3rem;
    }
    header {
      margin-bottom: 1.75rem;
    }
    .logo {
      font-size: 1.75rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      background: linear-gradient(135deg, var(--accent), var(--accent-alt));
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
      margin: 0 0 0.35rem;
    }
    .tagline {
      margin: 0;
      color: var(--dim);
      font-size: 0.95rem;
    }
    .search-wrap {
      position: relative;
      margin-bottom: 1.25rem;
    }
    .search-wrap svg {
      position: absolute;
      left: 1rem;
      top: 50%;
      transform: translateY(-50%);
      width: 1.1rem;
      height: 1.1rem;
      opacity: 0.55;
      pointer-events: none;
    }
  #search {
      width: 100%;
      font-size: 1.05rem;
      padding: 0.85rem 1rem 0.85rem 2.75rem;
      border-radius: var(--radius);
      border: 1px solid color-mix(in srgb, var(--border) 80%, var(--accent));
      background: var(--bg-elevated);
      color: var(--title);
      outline: none;
      box-shadow: var(--shadow);
      transition: border-color 0.15s, box-shadow 0.15s;
    }
    #search:focus {
      border-color: color-mix(in srgb, var(--accent) 65%, white);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 25%, transparent), var(--shadow);
    }
    .meta {
      font-size: 0.82rem;
      color: var(--muted);
      margin-bottom: 1rem;
    }
    .meta kbd {
      font: inherit;
      padding: 0.1rem 0.4rem;
      border-radius: 4px;
      border: 1px solid var(--border);
      background: var(--bg-elevated);
      color: var(--dim);
    }
    .layout {
      display: grid;
      grid-template-columns: minmax(260px, 340px) 1fr;
      gap: 1rem;
      min-height: 60vh;
    }
    @media (max-width: 820px) {
      .layout { grid-template-columns: 1fr; }
    }
    .panel {
      border-radius: var(--radius);
      border: 1px solid color-mix(in srgb, var(--border) 90%, transparent);
      background: color-mix(in srgb, var(--bg-elevated) 92%, transparent);
      backdrop-filter: blur(12px);
      overflow: hidden;
      display: flex;
      flex-direction: column;
      min-height: 420px;
    }
    .panel-h {
      padding: 0.75rem 1rem;
      font-size: 0.72rem;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      color: var(--muted);
      border-bottom: 1px solid var(--border);
    }
    #list {
      list-style: none;
      margin: 0;
      padding: 0.35rem;
      overflow: auto;
      flex: 1;
    }
    #list li {
      padding: 0.65rem 0.75rem;
      border-radius: 8px;
      cursor: pointer;
      border: 1px solid transparent;
      transition: background 0.12s, border-color 0.12s;
    }
    #list li:hover { background: var(--bg-hover); }
    #list li.active {
      background: color-mix(in srgb, var(--accent) 14%, var(--bg-hover));
      border-color: color-mix(in srgb, var(--accent) 35%, transparent);
    }
    #list .cmd {
      display: block;
      font-weight: 600;
      font-size: 0.88rem;
      color: var(--title);
      font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
    }
    #list .desc {
      display: block;
      margin-top: 0.2rem;
      font-size: 0.78rem;
      color: var(--dim);
      line-height: 1.35;
    }
    #detail {
      padding: 1.25rem 1.35rem 1.5rem;
      overflow: auto;
      flex: 1;
    }
    #detail h2 {
      margin: 0 0 0.5rem;
      font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
      font-size: 1.15rem;
      color: var(--title);
    }
    #detail .lead {
      margin: 0 0 1.25rem;
      color: var(--dim);
      line-height: 1.55;
      font-size: 0.95rem;
    }
    #detail h3 {
      margin: 1.25rem 0 0.6rem;
      font-size: 0.72rem;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: var(--accent-alt);
    }
    .example {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin: 0.35rem 0;
      padding: 0.55rem 0.65rem;
      border-radius: 8px;
      background: var(--bg);
      border: 1px solid var(--border);
      font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
      font-size: 0.82rem;
    }
    .example code { flex: 1; color: var(--text); word-break: break-all; }
    .example button {
      flex-shrink: 0;
      border: none;
      border-radius: 6px;
      padding: 0.35rem 0.55rem;
      font-size: 0.72rem;
      cursor: pointer;
      background: color-mix(in srgb, var(--accent) 22%, var(--bg-elevated));
      color: var(--title);
    }
    .example button:hover { background: color-mix(in srgb, var(--accent) 35%, var(--bg-elevated)); }
    .opt {
      display: grid;
      grid-template-columns: minmax(120px, 200px) 1fr;
      gap: 0.75rem;
      padding: 0.45rem 0;
      border-bottom: 1px solid color-mix(in srgb, var(--border) 50%, transparent);
      font-size: 0.85rem;
    }
    .opt:last-child { border-bottom: none; }
    .opt .flags { font-family: ui-monospace, monospace; color: var(--ok); }
    .opt .help { color: var(--dim); line-height: 1.45; }
    .empty {
      padding: 2rem;
      text-align: center;
      color: var(--muted);
    }
  </style>
</head>
<body>
  <div class="shell">
    <header>
      <h1 class="logo">KNACK</h1>
      <p class="tagline">Command guide — searchable manual with copy-paste examples</p>
    </header>
    <div class="search-wrap">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3-3"/></svg>
      <input id="search" type="search" placeholder="Search commands… (e.g. workspace worker, map-add, tunnel)" autocomplete="off" autofocus />
    </div>
    <p class="meta"><span id="count"></span> · Press <kbd>/</kbd> to focus search · <kbd>↑</kbd><kbd>↓</kbd> to navigate</p>
    <div class="layout">
      <section class="panel" aria-label="Commands">
        <div class="panel-h">Commands</div>
        <ul id="list"></ul>
      </section>
      <section class="panel" aria-label="Details">
        <div class="panel-h">Usage</div>
        <div id="detail" class="empty">Select a command</div>
      </section>
    </div>
  </div>
  <script type="application/json" id="guide-data">${safeJson}</script>
  <script>
    const ENTRIES = JSON.parse(document.getElementById('guide-data').textContent);

    function fuzzyMatch(query, text) {
      const q = query.trim().toLowerCase();
      if (!q) return { score: 1 };
      const t = String(text).toLowerCase();
      let qi = 0, score = 0, consecutive = 0, lastTi = -2;
      for (let ti = 0; ti < t.length && qi < q.length; ti++) {
        if (t[ti] !== q[qi]) continue;
        consecutive = lastTi === ti - 1 ? consecutive + 1 : 1;
        const wordBoundary = ti === 0 || /[\\s/_-]/.test(t[ti - 1]);
        score += consecutive * 3 + (wordBoundary ? 12 : 0) + Math.max(0, 8 - ti);
        lastTi = ti;
        qi++;
      }
      if (qi < q.length) return null;
      return { score };
    }

    function haystack(entry) {
      return [entry.command, entry.description, ...(entry.examples || []), ...(entry.options || []).map(o => o.flags)].join(' ');
    }

    function filterEntries(query) {
      if (!query.trim()) return ENTRIES.slice();
      return ENTRIES
        .map(e => {
          const m = fuzzyMatch(query, haystack(e));
          return m ? { e, score: m.score } : null;
        })
        .filter(Boolean)
        .sort((a, b) => b.score - a.score || a.e.command.localeCompare(b.e.command))
        .map(x => x.e);
    }

    let filtered = ENTRIES.slice();
    let selected = 0;

    const listEl = document.getElementById('list');
    const detailEl = document.getElementById('detail');
    const searchEl = document.getElementById('search');
    const countEl = document.getElementById('count');

    function esc(s) {
      return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
    }

    function renderDetail(entry) {
      if (!entry) {
        detailEl.className = 'empty';
        detailEl.innerHTML = 'Select a command';
        return;
      }
      detailEl.className = '';
      const examples = (entry.examples || []).map((ex, i) =>
        '<div class="example"><code>' + esc(ex) + '</code><button type="button" data-copy="' + esc(ex) + '">Copy</button></div>'
      ).join('');
      const opts = (entry.options || []).slice(0, 12).map(o =>
        '<div class="opt"><div class="flags">' + esc(o.flags) + '</div><div class="help">' + esc(o.description || '—') + '</div></div>'
      ).join('');
      const more = (entry.options || []).length > 12
        ? '<p class="lead">' + esc('knack ' + entry.key + ' --help') + ' for full options</p>' : '';
      detailEl.innerHTML =
        '<h2>' + esc(entry.command) + '</h2>' +
        '<p class="lead">' + esc(entry.description || '') + '</p>' +
        '<h3>Examples</h3>' + (examples || '<p class="lead">—</p>') +
        (opts ? '<h3>Options</h3>' + opts + more : '');
      detailEl.querySelectorAll('[data-copy]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const text = btn.getAttribute('data-copy');
          try {
            await navigator.clipboard.writeText(text);
            btn.textContent = 'Copied';
            setTimeout(() => { btn.textContent = 'Copy'; }, 1200);
          } catch { /* noop */ }
        });
      });
    }

    function renderList() {
      countEl.textContent = filtered.length + ' command' + (filtered.length === 1 ? '' : 's');
      if (selected >= filtered.length) selected = Math.max(0, filtered.length - 1);
      if (!filtered.length) {
        listEl.innerHTML = '<li class="empty">No matches</li>';
        renderDetail(null);
        return;
      }
      listEl.innerHTML = filtered.map((entry, i) =>
        '<li data-i="' + i + '" class="' + (i === selected ? 'active' : '') + '">' +
          '<span class="cmd">' + esc(entry.command) + '</span>' +
          (entry.description ? '<span class="desc">' + esc(entry.description) + '</span>' : '') +
        '</li>'
      ).join('');
      listEl.querySelectorAll('li[data-i]').forEach(li => {
        li.addEventListener('click', () => {
          selected = Number(li.dataset.i);
          renderList();
          renderDetail(filtered[selected]);
        });
      });
      renderDetail(filtered[selected]);
      const active = listEl.querySelector('li.active');
      if (active) active.scrollIntoView({ block: 'nearest' });
    }

    searchEl.addEventListener('input', () => {
      filtered = filterEntries(searchEl.value);
      selected = 0;
      renderList();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && document.activeElement !== searchEl) {
        e.preventDefault();
        searchEl.focus();
        return;
      }
      if (document.activeElement === searchEl && ['ArrowDown','ArrowUp'].includes(e.key)) {
        e.preventDefault();
      }
      if (e.key === 'ArrowDown') {
        selected = Math.min(filtered.length - 1, selected + 1);
        renderList();
      }
      if (e.key === 'ArrowUp') {
        selected = Math.max(0, selected - 1);
        renderList();
      }
    });

    filtered = ENTRIES.slice();
    renderList();
  </script>
</body>
</html>`;
}