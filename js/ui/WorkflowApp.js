/**
 * Ink-powered live workflow runner (Static scrollback + live bottom spinner).
 */
import { React, html, Box, Text, Static, render } from './html.js';
import { BrandHeader, Spinner } from './components.js';
import { useKnackTheme, GLYPHS, formatDuration } from './theme.js';

function StepRow({ item, theme }) {
  if (item.kind === 'header') {
    return html`
      <${BrandHeader}
        tag=${item.tag}
        title=${item.title}
        subtitle=${item.subtitle}
        theme=${theme}
      />
    `;
  }

  const icon =
    item.kind === 'ok'
      ? html`<${Text} color=${theme.ok}>${GLYPHS.ok}<//>`
      : item.kind === 'skip'
        ? html`<${Text} color=${theme.dim}>○<//>`
        : html`<${Text} color=${theme.err}>${GLYPHS.err}<//>`;

  return html`
    <${Box} flexDirection="row" gap=${1} paddingLeft=${1}>
      <${Text} color=${theme.border}>${GLYPHS.rail}<//>
      ${icon}
      <${Text} color=${item.kind === 'skip' ? theme.dim : theme.text}>${item.label}<//>
      ${item.detail ? html`<${Text} color=${theme.dim}>${item.detail}<//>` : null}
      ${item.durationMs != null
        ? html`<${Text} color=${theme.dim}>(${formatDuration(item.durationMs)})<//>`
        : null}
    <//>
  `;
}

export function WorkflowApp({ items, active, theme }) {
  return html`
    <${Box} flexDirection="column">
      <${Static} items=${items}>
        ${(item) => html`<${StepRow} key=${item.id} item=${item} theme=${theme} />`}
      <//>
      ${active
        ? html`
            <${Box} flexDirection="row" gap=${1} paddingLeft=${1}>
              <${Text} color=${theme.border}>${GLYPHS.rail}<//>
              <${Spinner}
                label=${active.label}
                startTime=${active.startTime}
                quip=${true}
                theme=${theme}
              />
            <//>
          `
        : null}
    <//>
  `;
}

/**
 * Create an Ink-backed workflow controller for TTY terminals.
 * @param {{ palette?: string, noColor?: boolean }} [options]
 */
export function createInkWorkflowController(options = {}) {
  const theme = useKnackTheme(options);
  let seq = 0;
  let items = [];
  let active = null;
  let instance = null;

  function ensureMounted() {
    if (!instance) {
      instance = render(
        html`<${WorkflowApp} items=${items} active=${active} theme=${theme} />`,
        { exitOnCtrlC: true, patchConsole: false }
      );
    }
  }

  function rerender() {
    if (!instance) return;
    instance.rerender(
      html`<${WorkflowApp} items=${items} active=${active} theme=${theme} />`
    );
  }

  function pushHeader({ tag = 'knack', title, subtitle }) {
    ensureMounted();
    items = [...items, { id: `h-${++seq}`, kind: 'header', tag, title, subtitle }];
    rerender();
  }

  function start(label) {
    ensureMounted();
    active = { label, startTime: Date.now() };
    rerender();
  }

  function finish(kind, label, detail) {
    const durationMs = active ? Date.now() - active.startTime : null;
    active = null;
    items = [...items, { id: `s-${++seq}`, kind, label, detail, durationMs }];
    if (instance) {
      rerender();
    }
  }

  function unmount() {
    if (instance) {
      active = null;
      rerender();
      instance.unmount();
      instance = null;
    }
  }

  return {
    pushHeader,
    start,
    succeed: (label, detail) => finish('ok', label, detail),
    skip: (label, detail) => finish('skip', label, detail),
    fail: (label) => finish('err', label),
    unmount,
  };
}
