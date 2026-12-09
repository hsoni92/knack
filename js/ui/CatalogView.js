/**
 * Rail-style catalog list (header card + open entries, no cramped tables).
 */
import { React, html, Box, Text, render } from './html.js';
import { BrandHeader, StatusBadge } from './components.js';
import { useKnackTheme, GLYPHS } from './theme.js';
import { getTerminalBrand } from '../theme/knack-brand.js';
import { formatCliPanel } from '../theme/knack-cli-panel.js';

const MARGIN = '  ';

/**
 * @param {{ entry: import('../cli/catalog-views.js').CatalogEntry, theme: ReturnType<typeof useKnackTheme>, depth?: number }} props
 */
export function CatalogEntryView({ entry, theme, depth = 0 }) {
  if (entry.type === 'section') {
    return html`
      <${Box} marginTop=${depth > 0 ? 1 : 0} marginBottom=${0} paddingLeft=${depth * 2}>
        <${Text} color=${theme.accent} bold>${entry.title ?? ''}<//>
      <//>
    `;
  }

  if (entry.type === 'hint') {
    const line = entry.lines?.[0] ?? '';
    return html`
      <${Box} paddingLeft=${4 + depth * 2} marginBottom=${1}>
        <${Text} color=${theme.dim} italic>${GLYPHS.arrow} ${line}<//>
      <//>
    `;
  }

  const isChild = depth > 0;
  const leading = isChild ? '└' : GLYPHS.step;
  const leadingColor = isChild ? theme.dim : theme.accent;

  return html`
    <${Box} flexDirection="column" marginBottom=${1}>
      <${Box} flexDirection="row" gap=${1} paddingLeft=${depth * 2}>
        ${depth === 0
          ? html`<${Text} color=${theme.border}>${GLYPHS.rail}<//>`
          : html`<${Text}> <//>`}
        <${Text} color=${leadingColor}>${leading}<//>
        <${Text} color=${theme.title} bold>${entry.title ?? ''}<//>
        ${entry.meta ? html`<${Text} color=${theme.dim}> ${entry.meta}<//>` : null}
        ${entry.badge
          ? html`<${StatusBadge} tone=${entry.badge.tone ?? 'info'} label=${entry.badge.label} theme=${theme} />`
          : null}
      <//>
      ${(entry.lines ?? []).map(
        (line, idx) => html`
          <${Box} key=${idx} paddingLeft=${4 + depth * 2}>
            <${Text} color=${theme.dim}>${line}<//>
          <//>
        `
      )}
      ${(entry.children ?? []).map((child, idx) => html`
        <${CatalogEntryView} key=${child.id ?? idx} entry=${child} theme=${theme} depth=${depth + 1} />
      `)}
    <//>
  `;
}

export function CatalogView({
  tag = 'knack',
  title,
  subtitle,
  entries = [],
  emptyMessage = 'Nothing to show.',
  footer,
  palette,
  noColor,
}) {
  const theme = useKnackTheme({ palette, noColor });

  return html`
    <${Box} flexDirection="column" paddingX=${1}>
      <${BrandHeader} tag=${tag} title=${title} subtitle=${subtitle} theme=${theme} />
      ${entries.length === 0
        ? html`
            <${Box} paddingLeft=${1} marginBottom=${1}>
              <${Text} color=${theme.dim}>${GLYPHS.dot} ${emptyMessage}<//>
            <//>
          `
        : html`
            <${Box} flexDirection="column" marginTop=${0}>
              ${entries.map(
                (entry, idx) => html`
                  <${CatalogEntryView} key=${entry.id ?? `e-${idx}`} entry=${entry} theme=${theme} />
                `
              )}
            <//>
          `}
      ${footer
        ? html`
            <${Box} marginTop=${1} paddingLeft=${1}>
              <${Text} color=${theme.dim}>${footer}<//>
            <//>
          `
        : null}
    <//>
  `;
}

function catalogEntryToLines(entry, brand, depth = 0) {
  const { ansi: c, reset } = brand;
  const out = [];
  const pad = ' '.repeat(4 + depth * 2);

  if (entry.type === 'section') {
    out.push('', `${MARGIN}${c.accent}${entry.title ?? ''}${reset}`, '');
    return out;
  }

  if (entry.type === 'hint') {
    const line = entry.lines?.[0] ?? '';
    out.push(`${MARGIN}${pad}${c.dim}${GLYPHS.arrow} ${line}${reset}`);
    return out;
  }

  const rail = `${c.border}│${reset}`;
  const prefix = `${MARGIN}${rail} `;
  const glyph = depth > 0 ? '└' : GLYPHS.step;
  const glyphColor = depth > 0 ? c.dim : c.accent;
  const badge = entry.badge
    ? ` ${c[entry.badge.tone === 'warn' ? 'warn' : 'dim']}[${entry.badge.label}]${reset}`
    : '';
  const meta = entry.meta ? ` ${c.dim}${entry.meta}${reset}` : '';

  if (depth === 0) {
    out.push(
      `${prefix}${glyphColor}${glyph}${reset} ${c.title}${entry.title ?? ''}${reset}${meta}${badge}`
    );
  } else {
    out.push(
      `${MARGIN}${pad}${c.dim}${glyph}${reset} ${c.text}${entry.title ?? ''}${reset}${meta}${badge}`
    );
  }

  for (const line of entry.lines ?? []) {
    out.push(`${MARGIN}${pad}  ${c.dim}${line}${reset}`);
  }
  for (const child of entry.children ?? []) {
    out.push(...catalogEntryToLines(child, brand, depth + 1));
  }
  return out;
}

/**
 * @param {Parameters<typeof CatalogView>[0]} options
 */
export function formatCatalogOutput(options) {
  const brand = getTerminalBrand({ palette: options.palette, noColor: options.noColor });
  const entries = options.entries ?? [];
  const countSubtitle =
    options.subtitle ??
    (entries.length
      ? `${entries.length} entr${entries.length === 1 ? 'y' : 'ies'}`
      : undefined);

  if (!entries.length) {
    return formatCliPanel({
      tag: options.tag ?? 'knack',
      title: options.title,
      subtitle: countSubtitle,
      bullets: [{ tone: 'muted', text: options.emptyMessage ?? 'Nothing to show.' }],
      palette: options.palette,
      noColor: options.noColor,
    });
  }

  const parts = [
    formatCliPanel({
      tag: options.tag ?? 'knack',
      title: options.title,
      subtitle: countSubtitle,
      palette: options.palette,
      noColor: options.noColor,
    }),
    '',
    ...entries.flatMap((e) => catalogEntryToLines(e, brand, 0)),
  ];
  if (options.footer) {
    parts.push('', `${MARGIN}${brand.ansi.dim}${options.footer}${brand.reset}`);
  }
  parts.push('');
  return parts.join('\n');
}

export function renderCatalogInk(options) {
  const inst = render(html`<${CatalogView} ...${options} />`, {
    exitOnCtrlC: true,
    patchConsole: false,
  });
  inst.unmount();
}