/**
 * Reusable Claude-Code-inspired Ink UI primitives for Knack.
 */
import { React, html, Box, Text } from './html.js';
import { SPINNER_FRAMES, GLYPHS, THINKING_QUIPS, formatDuration } from './theme.js';

const { useState, useEffect } = React;

/**
 * Animated braille spinner with optional elapsed timer and rotating quip.
 */
export function Spinner({ label, theme, showElapsed = true, startTime, quip = false }) {
  const [frame, setFrame] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const origin = startTime ?? now;

  useEffect(() => {
    const timer = setInterval(() => {
      setFrame((f) => (f + 1) % SPINNER_FRAMES.length);
      setNow(Date.now());
    }, 80);
    return () => clearInterval(timer);
  }, []);

  const elapsedMs = Math.max(0, now - origin);
  const quipIndex = Math.floor(elapsedMs / 3500) % THINKING_QUIPS.length;

  return html`
    <${Box} flexDirection="row" gap=${1}>
      <${Text} color=${theme.accent}>${SPINNER_FRAMES[frame]}<//>
      <${Text} color=${theme.text}>${label}<//>
      ${showElapsed && elapsedMs >= 400
        ? html`<${Text} color=${theme.dim}>(${formatDuration(elapsedMs)})<//>`
        : null}
      ${quip && elapsedMs >= 2500
        ? html`<${Text} color=${theme.dim} italic>— ${THINKING_QUIPS[quipIndex]}<//>`
        : null}
    <//>
  `;
}

/**
 * Branded header card: `knack · <title>` with optional subtitle.
 */
export function BrandHeader({ tag = 'knack', title, subtitle, theme }) {
  return html`
    <${Box}
      flexDirection="column"
      borderStyle="round"
      borderColor=${theme.border}
      paddingX=${1}
      marginBottom=${1}
    >
      <${Box} flexDirection="row" gap=${1}>
        <${Text} color=${theme.accent} bold>${tag}<//>
        <${Text} color=${theme.dim}>${GLYPHS.dot}<//>
        <${Text} color=${theme.title} bold>${title}<//>
      <//>
      ${subtitle
        ? html`<${Text} color=${theme.dim}>${subtitle}<//>`
        : null}
    <//>
  `;
}

/**
 * Rounded section card with optional title and right-aligned badge.
 */
export function Card({ title, badge, theme, children, borderColor, paddingX = 1, marginBottom = 0 }) {
  return html`
    <${Box}
      flexDirection="column"
      borderStyle="round"
      borderColor=${borderColor ?? theme.border}
      paddingX=${paddingX}
      marginBottom=${marginBottom}
    >
      ${title
        ? html`
            <${Box} flexDirection="row" justifyContent="space-between" marginBottom=${0}>
              <${Text} color=${theme.title} bold>${title}<//>
              ${badge ?? null}
            <//>
          `
        : null}
      ${children}
    <//>
  `;
}

/**
 * Compact colored status pill.
 * @param {{ tone?: 'ok'|'warn'|'err'|'info'|'dim', label: string, theme: any }} props
 */
export function StatusBadge({ tone = 'info', label, theme }) {
  const color = theme[tone] ?? theme.info;
  return html`<${Text} color=${color} bold>[${label}]<//>`;
}

/**
 * Bottom keyboard hint bar.
 * @param {{ hints: Array<[string, string]>, theme: any }} props
 */
export function KeyHints({ hints, theme }) {
  return html`
    <${Box} flexDirection="row" gap=${2} marginTop=${1}>
      ${hints.map(
        ([key, desc]) => html`
          <${Box} key=${key} flexDirection="row" gap=${1}>
            <${Text} color=${theme.accent} bold>${key}<//>
            <${Text} color=${theme.dim}>${desc}<//>
          <//>
        `
      )}
    <//>
  `;
}
