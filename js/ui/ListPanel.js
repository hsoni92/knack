/**
 * Branded Ink list/table panel for `printCliListPanel`.
 */
import { React, html, Box, Text, render } from './html.js';
import { BrandHeader, Card } from './components.js';
import { useKnackTheme, GLYPHS } from './theme.js';

function ListPanelView({ tag = 'knack', title, subtitle, data = [], emptyMessage = 'No items to show.' }) {
  const theme = useKnackTheme();
  const rows = (data || []).filter((r) => r && typeof r === 'object');
  const headers = rows.length ? Object.keys(rows[0]) : [];
  const countLine = subtitle || (rows.length ? `Showing ${rows.length} item${rows.length === 1 ? '' : 's'}` : undefined);

  const widths = headers.map((h) => {
    let max = h.length;
    for (const r of rows) {
      max = Math.max(max, String(r[h] ?? '').length);
    }
    return Math.min(max + 2, 36);
  });

  const pad = (val, w) => {
    const s = String(val ?? '');
    return s.length >= w ? `${s.slice(0, Math.max(1, w - 1))}…` : s + ' '.repeat(w - s.length);
  };

  return html`
    <${Box} flexDirection="column" paddingX=${1}>
      <${BrandHeader} tag=${tag} title=${title} subtitle=${countLine} theme=${theme} />
      <${Card} theme=${theme}>
        ${rows.length === 0
          ? html`<${Text} color=${theme.dim}>${GLYPHS.dot} ${emptyMessage}<//>`
          : html`
              <${Box} flexDirection="column">
                <${Box} flexDirection="row">
                  ${headers.map((h, i) => html`<${Text} key=${h} color=${theme.dim} bold>${pad(h, widths[i])}<//>`)}
                <//>
                ${rows.map(
                  (row, rIdx) => html`
                    <${Box} key=${rIdx} flexDirection="row">
                      ${headers.map(
                        (h, cIdx) => html`
                          <${Text} key=${h} color=${cIdx === 0 ? theme.accent : theme.text}>
                            ${pad(row[h] ?? '—', widths[cIdx])}
                          <//>
                        `
                      )}
                    <//>
                  `
                )}
              <//>
            `}
      <//>
    <//>
  `;
}

export function renderListPanelInk(options) {
  const inst = render(html`<${ListPanelView} ...${options} />`, { exitOnCtrlC: true });
  inst.unmount();
}
