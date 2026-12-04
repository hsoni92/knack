import fs from 'fs-extra';
import path from 'path';
import { paths } from '../../common.js';
import { getTerminalBrand } from '../../theme/knack-brand.js';
import { buildKnackLogoSvg } from '../../tools/knack-logo-art.js';

/** Same block KNACK art as the CLI (bundled SVG or live render). */
async function loadGuideLogoSvg() {
  const bundled = path.join(paths.base, 'brand', 'knack-readme-banner.svg');
  if (await fs.pathExists(bundled)) {
    return fs.readFile(bundled, 'utf8');
  }
  return buildKnackLogoSvg({ lighten: 0.05 });
}

/**
 * @param {import('./collect-commands.js').GuideEntry[]} entries
 */
export async function buildGuidePage(entries) {
  const brand = getTerminalBrand();
  const { accent, accentAlt, text, title, dim, border, muted, ok } = brand.hex;
  const safeJson = JSON.stringify(entries).replace(/</g, '\\u003c');
  const logoSvg = await loadGuideLogoSvg();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Knack · Command guide</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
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
      --bg: #07050c;
      --glass: rgba(18, 14, 28, 0.72);
      --glass-border: color-mix(in srgb, var(--accent) 22%, transparent);
      --ease: cubic-bezier(0.22, 1, 0.36, 1);
      --ease-soft: cubic-bezier(0.4, 0, 0.2, 1);
    }
    *, *::before, *::after { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      min-height: 100vh;
      color: var(--text);
      font-family: "Inter", ui-sans-serif, system-ui, sans-serif;
      background: var(--bg);
      overflow-x: hidden;
    }
    .aurora {
      pointer-events: none;
      position: fixed;
      inset: -20%;
      z-index: 0;
      background:
        radial-gradient(ellipse 45% 38% at 15% 8%, color-mix(in srgb, var(--accent) 32%, transparent), transparent 68%),
        radial-gradient(ellipse 40% 35% at 88% 12%, color-mix(in srgb, var(--accent-alt) 28%, transparent), transparent 70%),
        radial-gradient(ellipse 50% 40% at 50% 100%, color-mix(in srgb, var(--accent) 12%, transparent), transparent 65%);
      animation: drift 18s var(--ease-soft) infinite alternate;
    }
    @keyframes drift {
      from { transform: translate3d(0, 0, 0) scale(1); }
      to { transform: translate3d(-2%, 2%, 0) scale(1.04); }
    }
    .grain {
      pointer-events: none;
      position: fixed;
      inset: 0;
      z-index: 1;
      opacity: 0.035;
      background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
    }
    .stage {
      position: relative;
      z-index: 2;
      max-width: 36rem;
      margin: 0 auto;
      padding: 2.5rem 1.25rem 4rem;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .logo-wrap {
      width: min(100%, 20rem);
      margin: 0 auto 0.5rem;
      filter: drop-shadow(0 12px 40px color-mix(in srgb, var(--accent) 35%, transparent));
      transition: transform 0.6s var(--ease), filter 0.6s var(--ease);
    }
    .logo-wrap svg {
      display: block;
      width: 100%;
      height: auto;
    }
    .logo-wrap:hover {
      transform: translateY(-2px) scale(1.01);
      filter: drop-shadow(0 16px 48px color-mix(in srgb, var(--accent-alt) 40%, transparent));
    }
    .subtitle {
      margin: 0 0 1.75rem;
      font-size: 0.9rem;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--muted);
      text-align: center;
      transition: opacity 0.4s var(--ease);
    }
    .search-shell {
      width: 100%;
      position: relative;
      margin-bottom: 0.75rem;
    }
    .search-shell::before {
      content: "";
      position: absolute;
      inset: -1px;
      border-radius: 999px;
      background: linear-gradient(120deg, var(--accent), var(--accent-alt), var(--accent));
      background-size: 200% 200%;
      opacity: 0.45;
      z-index: 0;
      animation: shimmer 6s var(--ease-soft) infinite;
      transition: opacity 0.35s var(--ease);
    }
    .search-shell:focus-within::before { opacity: 0.85; }
    @keyframes shimmer {
      0%, 100% { background-position: 0% 50%; }
      50% { background-position: 100% 50%; }
    }
    .search-inner {
      position: relative;
      z-index: 1;
      display: flex;
      align-items: center;
      gap: 0.65rem;
      padding: 0.2rem 0.2rem 0.2rem 1.1rem;
      border-radius: 999px;
      background: var(--glass);
      backdrop-filter: blur(20px) saturate(1.2);
      border: 1px solid var(--glass-border);
      transition: box-shadow 0.4s var(--ease), border-color 0.4s var(--ease);
    }
    .search-shell:focus-within .search-inner {
      box-shadow: 0 16px 48px rgba(0, 0, 0, 0.35), 0 0 0 1px color-mix(in srgb, var(--accent) 40%, transparent);
    }
    .search-inner svg {
      width: 1.15rem;
      height: 1.15rem;
      flex-shrink: 0;
      color: var(--dim);
      transition: color 0.3s var(--ease), transform 0.3s var(--ease);
    }
    .search-shell:focus-within .search-inner svg {
      color: var(--accent-alt);
      transform: scale(1.05);
    }
    #search {
      flex: 1;
      border: none;
      background: transparent;
      font: 500 1.02rem/1.4 "Inter", sans-serif;
      color: var(--title);
      padding: 0.75rem 0.5rem 0.75rem 0;
      outline: none;
      min-width: 0;
    }
    #search::placeholder { color: var(--muted); font-weight: 400; }
    .hints {
      width: 100%;
      text-align: center;
      font-size: 0.78rem;
      color: var(--muted);
      margin: 0 0 1.75rem;
    }
    .hints kbd {
      font: 500 0.72rem "JetBrains Mono", monospace;
      padding: 0.15rem 0.45rem;
      border-radius: 6px;
      border: 1px solid color-mix(in srgb, var(--border) 80%, transparent);
      background: color-mix(in srgb, var(--bg) 60%, transparent);
      color: var(--dim);
    }
    #count {
      color: var(--dim);
      transition: opacity 0.3s var(--ease);
    }
    .results {
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .card {
      --delay: 0ms;
      opacity: 0;
      transform: translateY(16px) scale(0.985);
      animation: card-in 0.55s var(--ease) forwards;
      animation-delay: var(--delay);
      padding: 1.15rem 1.2rem 1.25rem;
      border-radius: 1.1rem;
      background: linear-gradient(
        165deg,
        color-mix(in srgb, var(--glass) 90%, transparent),
        color-mix(in srgb, var(--bg) 40%, transparent)
      );
      border: 1px solid color-mix(in srgb, var(--border) 70%, transparent);
      backdrop-filter: blur(16px);
      transition:
        transform 0.45s var(--ease),
        border-color 0.45s var(--ease),
        box-shadow 0.45s var(--ease),
        background 0.45s var(--ease);
      scroll-margin-top: 6rem;
    }
    @keyframes card-in {
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .card:hover {
      transform: translateY(-2px);
      border-color: color-mix(in srgb, var(--accent) 35%, transparent);
    }
    .card.is-active {
      border-color: color-mix(in srgb, var(--accent) 55%, var(--accent-alt));
      box-shadow:
        0 0 0 1px color-mix(in srgb, var(--accent) 30%, transparent),
        0 24px 64px rgba(0, 0, 0, 0.4),
        0 0 80px color-mix(in srgb, var(--accent) 12%, transparent);
      background: linear-gradient(
        165deg,
        color-mix(in srgb, var(--accent) 8%, var(--glass)),
        color-mix(in srgb, var(--bg) 30%, transparent)
      );
    }
    .card-head { margin-bottom: 0.85rem; }
    .card .cmd {
      margin: 0 0 0.4rem;
      font: 600 0.95rem/1.35 "JetBrains Mono", ui-monospace, monospace;
      color: var(--title);
      transition: color 0.3s var(--ease);
    }
    .card.is-active .cmd { color: color-mix(in srgb, var(--title) 85%, var(--accent-alt)); }
    .card .desc {
      margin: 0;
      font-size: 0.88rem;
      line-height: 1.55;
      color: var(--dim);
    }
    .card-examples {
      display: flex;
      flex-direction: column;
      gap: 0.45rem;
    }
    .example {
      display: flex;
      align-items: center;
      gap: 0.55rem;
      padding: 0.55rem 0.65rem;
      border-radius: 0.65rem;
      border: 1px solid color-mix(in srgb, var(--border) 55%, transparent);
      background: color-mix(in srgb, var(--bg) 55%, transparent);
      transition: border-color 0.35s var(--ease), background 0.35s var(--ease), transform 0.35s var(--ease);
    }
    .card.is-active .example {
      border-color: color-mix(in srgb, var(--accent) 25%, transparent);
    }
    .example:hover {
      transform: translateX(3px);
      background: color-mix(in srgb, var(--accent) 6%, var(--bg));
    }
    .example code {
      flex: 1;
      font: 400 0.78rem/1.45 "JetBrains Mono", monospace;
      color: var(--text);
      word-break: break-word;
    }
    .example button {
      flex-shrink: 0;
      border: none;
      border-radius: 8px;
      padding: 0.35rem 0.65rem;
      font: 500 0.68rem "Inter", sans-serif;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      cursor: pointer;
      color: var(--title);
      background: color-mix(in srgb, var(--accent) 28%, transparent);
      transition: background 0.25s var(--ease), transform 0.2s var(--ease);
    }
    .example button:hover {
      background: color-mix(in srgb, var(--accent) 42%, transparent);
      transform: scale(1.03);
    }
    .options-toggle {
      margin-top: 0.85rem;
      font-size: 0.72rem;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--muted);
      cursor: pointer;
      user-select: none;
      transition: color 0.3s var(--ease);
    }
    .options-toggle:hover { color: var(--accent-alt); }
    .options {
      max-height: 0;
      overflow: hidden;
      opacity: 0;
      transition: max-height 0.45s var(--ease), opacity 0.35s var(--ease), margin 0.35s var(--ease);
      margin-top: 0;
    }
    .options.is-open {
      max-height: 24rem;
      opacity: 1;
      margin-top: 0.65rem;
    }
    .opt {
      display: grid;
      grid-template-columns: 1fr;
      gap: 0.2rem;
      padding: 0.5rem 0;
      border-bottom: 1px solid color-mix(in srgb, var(--border) 40%, transparent);
      font-size: 0.8rem;
    }
    .opt:last-child { border-bottom: none; }
    .opt .flags {
      font-family: "JetBrains Mono", monospace;
      font-size: 0.75rem;
      color: var(--ok);
    }
    .opt .help { color: var(--dim); line-height: 1.45; }
    .empty-state {
      text-align: center;
      padding: 2.5rem 1rem;
      color: var(--muted);
      animation: card-in 0.5s var(--ease) forwards;
    }
  </style>
</head>
<body>
  <div class="aurora" aria-hidden="true"></div>
  <div class="grain" aria-hidden="true"></div>
  <main class="stage">
    <div class="logo-wrap" aria-hidden="true">${logoSvg}</div>
    <p class="subtitle">Command guide</p>
    <div class="search-shell">
      <div class="search-inner">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3-3"/></svg>
        <input id="search" type="search" placeholder="Search commands…" autocomplete="off" spellcheck="false" autofocus />
      </div>
    </div>
    <p class="hints"><span id="count"></span> · <kbd>/</kbd> search · <kbd>↑</kbd><kbd>↓</kbd> highlight</p>
    <div id="results" class="results" role="list"></div>
  </main>
  <script type="application/json" id="guide-data">${safeJson}</script>
  <script>
    const ENTRIES = JSON.parse(document.getElementById('guide-data').textContent);
    const resultsEl = document.getElementById('results');
    const searchEl = document.getElementById('search');
    const countEl = document.getElementById('count');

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

    function esc(s) {
      return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
    }

    function renderCard(entry, i) {
      const active = i === selected ? ' is-active' : '';
      const examples = (entry.examples || []).map(ex =>
        '<div class="example"><code>' + esc(ex) + '</code><button type="button" data-copy="' + esc(ex) + '">Copy</button></div>'
      ).join('');
      const opts = (entry.options || []).slice(0, 10).map(o =>
        '<div class="opt"><div class="flags">' + esc(o.flags) + '</div><div class="help">' + esc(o.description || '—') + '</div></div>'
      ).join('');
      const optionsBlock = opts
        ? '<div><div class="options-toggle" data-toggle>Options</div><div class="options">' + opts + '</div></div>'
        : '';
      return '<article class="card' + active + '" role="listitem" data-i="' + i + '" style="--delay:' + Math.min(i, 14) * 45 + 'ms" id="card-' + i + '">' +
        '<div class="card-head"><h2 class="cmd">' + esc(entry.command) + '</h2>' +
        (entry.description ? '<p class="desc">' + esc(entry.description) + '</p>' : '') +
        '</div><div class="card-examples">' + (examples || '<p class="desc">—</p>') + '</div>' +
        optionsBlock +
        '</article>';
    }

    function render() {
      if (selected >= filtered.length) selected = Math.max(0, filtered.length - 1);
      countEl.textContent = filtered.length + ' command' + (filtered.length === 1 ? '' : 's');
      if (!filtered.length) {
        resultsEl.innerHTML = '<div class="empty-state">No matches — try another search</div>';
        return;
      }
      resultsEl.innerHTML = filtered.map((e, i) => renderCard(e, i)).join('');
      const activeEl = document.getElementById('card-' + selected);
      if (activeEl) activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    resultsEl.addEventListener('click', (e) => {
      const card = e.target.closest('.card');
      if (card?.dataset.i != null) {
        selected = Number(card.dataset.i);
        render();
      }
      const toggle = e.target.closest('[data-toggle]');
      if (toggle) {
        const opts = toggle.nextElementSibling;
        if (opts) opts.classList.toggle('is-open');
      }
      const btn = e.target.closest('[data-copy]');
      if (btn) {
        const text = btn.getAttribute('data-copy');
        navigator.clipboard.writeText(text).then(() => {
          btn.textContent = 'Copied';
          setTimeout(() => { btn.textContent = 'Copy'; }, 1100);
        }).catch(() => {});
      }
    });

    searchEl.addEventListener('input', () => {
      filtered = filterEntries(searchEl.value);
      selected = 0;
      render();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && document.activeElement !== searchEl) {
        e.preventDefault();
        searchEl.focus();
        return;
      }
      if (!filtered.length) return;
      if (document.activeElement === searchEl && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
      }
      if (e.key === 'ArrowDown') {
        selected = Math.min(filtered.length - 1, selected + 1);
        render();
      }
      if (e.key === 'ArrowUp') {
        selected = Math.max(0, selected - 1);
        render();
      }
    });

    filtered = ENTRIES.slice();
    render();
  </script>
</body>
</html>`;
}