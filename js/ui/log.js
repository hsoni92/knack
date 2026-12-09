/**
 * Branded Ink-styled output helpers for managers and CLI workflows.
 * Falls back cleanly to plain stdout when not running in a TTY.
 */
import { React, html, Box, Text, render } from './html.js';
import { BrandHeader, Card, StatusBadge } from './components.js';
import { useKnackTheme, GLYPHS } from './theme.js';

function LogLine({ tone = 'info', text, detail }) {
  const theme = useKnackTheme();
  const glyph =
    tone === 'ok'
      ? GLYPHS.ok
      : tone === 'err'
        ? GLYPHS.err
        : tone === 'warn'
          ? GLYPHS.warn
          : GLYPHS.info;
  const color = theme[tone] ?? theme.info;

  return html`
    <${Box} flexDirection="row" gap=${1} paddingLeft=${1}>
      <${Text} color=${theme.border}>${GLYPHS.rail}<//>
      <${Text} color=${color}>${glyph}<//>
      <${Text} color=${theme.text}>${text}<//>
      ${detail ? html`<${Text} color=${theme.dim}>${detail}<//>` : null}
    <//>
  `;
}

function renderOnce(element) {
  const inst = render(element, { exitOnCtrlC: true, patchConsole: false });
  inst.unmount();
}

export const knackLog = {
  ok(text, detail) {
    if (!process.stdout.isTTY) {
      console.log(`✓ ${text}${detail ? ` (${detail})` : ''}`);
      return;
    }
    renderOnce(html`<${LogLine} tone="ok" text=${text} detail=${detail} />`);
  },
  err(text, detail) {
    if (!process.stdout.isTTY) {
      console.error(`✗ ${text}${detail ? ` (${detail})` : ''}`);
      return;
    }
    renderOnce(html`<${LogLine} tone="err" text=${text} detail=${detail} />`);
  },
  warn(text, detail) {
    if (!process.stdout.isTTY) {
      console.warn(`▲ ${text}${detail ? ` (${detail})` : ''}`);
      return;
    }
    renderOnce(html`<${LogLine} tone="warn" text=${text} detail=${detail} />`);
  },
  info(text, detail) {
    if (!process.stdout.isTTY) {
      console.log(`● ${text}${detail ? ` (${detail})` : ''}`);
      return;
    }
    renderOnce(html`<${LogLine} tone="info" text=${text} detail=${detail} />`);
  },
  card({ tag = 'knack', title, subtitle, badge, tone = 'info', rows = [] }) {
    if (!process.stdout.isTTY) {
      console.log(`${tag} · ${title}${subtitle ? ` — ${subtitle}` : ''}`);
      for (const [k, v] of rows) {
        console.log(`  ${k}: ${v}`);
      }
      return;
    }
    function CardView() {
      const theme = useKnackTheme();
      return html`
        <${Box} flexDirection="column" paddingX=${1}>
          <${BrandHeader} tag=${tag} title=${title} subtitle=${subtitle} theme=${theme} />
          <${Card}
            title=${title}
            badge=${badge ? html`<${StatusBadge} tone=${tone} label=${badge} theme=${theme} />` : null}
            theme=${theme}
          >
            ${rows.map(
              ([k, v], idx) => html`
                <${Box} key=${idx} flexDirection="row" gap=${1}>
                  <${Text} color=${theme.dim}>${k}:<//>
                  <${Text} color=${theme.text}>${String(v ?? '—')}<//>
                <//>
              `
            )}
          <//>
        <//>
      `;
    }
    renderOnce(html`<${CardView} />`);
  },
};
