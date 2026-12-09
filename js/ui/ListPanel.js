/**
 * Branded Ink list/table panel for `printCliListPanel`.
 */
import { React, html, Box, Text, render } from './html.js';
import { BrandHeader, Card } from './components.js';
import { useKnackTheme, GLYPHS } from './theme.js';
import { getTerminalBrand } from '../theme/knack-brand.js';
import { buildPanelTableRows, isBlankRow } from '../theme/knack-cli-panel.js';

function trimInset(line) {
  return String(line ?? '').replace(/^\s{3}/, '');
}

export function ListPanelView({
  tag = 'knack',
  title,
  subtitle,
  data = [],
  columns,
  emptyMessage = 'No items to show.',
  palette,
  noColor,
}) {
  const theme = useKnackTheme({ palette, noColor });
  const brand = getTerminalBrand({ palette, noColor });
  const rows = (data || []).filter((r) => r && typeof r === 'object' && !isBlankRow(r));
  const countLine =
    subtitle || (rows.length ? `Showing ${rows.length} item${rows.length === 1 ? '' : 's'}` : undefined);

  if (rows.length === 0) {
    return html`
      <${Box} flexDirection="column" paddingX=${1}>
        <${BrandHeader} tag=${tag} title=${title} subtitle=${countLine} theme=${theme} />
        <${Card} theme=${theme}>
          <${Text} color=${theme.dim}>${GLYPHS.dot} ${emptyMessage}<//>
        <//>
      <//>
    `;
  }

  const table = buildPanelTableRows(rows, columns, brand);

  return html`
    <${Box} flexDirection="column" paddingX=${1}>
      <${BrandHeader} tag=${tag} title=${title} subtitle=${countLine} theme=${theme} />
      <${Card} theme=${theme}>
        <${Box} flexDirection="column">
          ${table.colored.map(
            (line, idx) => html`
              <${Text} key=${idx}>${trimInset(line) || ' '}<//>
            `
          )}
        <//>
      <//>
    <//>
  `;
}

export function renderListPanelInk(options) {
  const inst = render(html`<${ListPanelView} ...${options} />`, {
    exitOnCtrlC: true,
    patchConsole: false,
  });
  inst.unmount();
}