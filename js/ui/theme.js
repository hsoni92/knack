/**
 * Ink UI theme tokens & personality helpers derived from knack-brand.js.
 */
import { getTerminalBrand } from '../theme/knack-brand.js';

/**
 * Resolve Ink-compatible hex color tokens from the active Knack brand palette.
 * @param {{ palette?: string, noColor?: boolean }} [options]
 */
export function useKnackTheme(options = {}) {
  const brand = getTerminalBrand(options);
  const { hex, noColor } = brand;
  return {
    noColor,
    palette: brand.palette,
    accent: noColor ? undefined : hex.accent,
    accentAlt: noColor ? undefined : hex.accentAlt,
    border: noColor ? undefined : hex.border,
    text: noColor ? undefined : hex.text,
    title: noColor ? undefined : hex.title,
    dim: noColor ? undefined : hex.dim,
    ok: noColor ? undefined : '#4ade80',
    warn: noColor ? undefined : '#fbbf24',
    err: noColor ? undefined : '#f87171',
    info: noColor ? undefined : '#38bdf8',
  };
}

export const SPINNER_FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

export const GLYPHS = {
  ok: '✓',
  err: '✗',
  warn: '▲',
  info: '●',
  step: '◆',
  dot: '·',
  arrow: '→',
  rail: '│',
};

/**
 * Subtle, warm status quips shown during longer operations.
 */
export const THINKING_QUIPS = [
  'tidying the appliance…',
  'checking the wires…',
  'aligning the bits…',
  'keeping things tidy…',
  'almost there…',
];

/**
 * Format milliseconds into a compact human duration (e.g. `420ms`, `3.4s`, `1m 12s`).
 * @param {number} ms
 */
export function formatDuration(ms) {
  if (ms < 1000) return `${Math.max(0, Math.round(ms))}ms`;
  const secs = ms / 1000;
  if (secs < 60) return `${secs.toFixed(1)}s`;
  const mins = Math.floor(secs / 60);
  const rem = Math.round(secs % 60);
  return `${mins}m ${rem}s`;
}
