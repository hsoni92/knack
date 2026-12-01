/**
 * Knack CLI brand colors — single source for logo gradient and terminal UI.
 * Change default palette here (or set KNACK_BRAND_PALETTE / KNACK_LOGO_PALETTE).
 */
import { resolvePalette, PALETTES } from 'oh-my-logo';

/** Default logo + terminal palette name (oh-my-logo). */
export const DEFAULT_BRAND_PALETTE =
  process.env.KNACK_BRAND_PALETTE || process.env.KNACK_LOGO_PALETTE || 'nebula';

export function resolveBrandGradient(paletteName = DEFAULT_BRAND_PALETTE) {
  return resolvePalette(paletteName) ?? PALETTES.nebula;
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHex({ r, g, b }) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((c) => c.toString(16).padStart(2, '0'))
    .join('')}`;
}

function mixHex(a, b, t) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex({
    r: A.r + (B.r - A.r) * t,
    g: A.g + (B.g - A.g) * t,
    b: A.b + (B.b - A.b) * t,
  });
}

function ansiFg(hex, { bold = false } = {}) {
  const { r, g, b } = hexToRgb(hex);
  const prefix = bold ? `\x1b[1;38;2;${r};${g};${b}m` : `\x1b[38;2;${r};${g};${b}m`;
  return prefix;
}

const RESET = '\x1b[0m';

/**
 * Terminal semantic colors derived from the brand gradient.
 * @param {{ palette?: string, noColor?: boolean }} [options]
 */
export function getTerminalBrand(options = {}) {
  const noColor = options.noColor ?? Boolean(process.env.NO_COLOR);
  const gradient = resolveBrandGradient(options.palette);
  const accent = gradient[0];
  const accentAlt = gradient[gradient.length - 1];

  const hex = {
    accent,
    accentAlt,
    text: mixHex(accentAlt, '#ffffff', 0.88),
    title: mixHex(accentAlt, '#ffffff', 0.92),
    dim: mixHex(accent, '#c8c0d4', 0.45),
    border: mixHex(accent, '#1a1524', 0.55),
    muted: mixHex(accent, '#6a6278', 0.35),
    ok: mixHex(accentAlt, '#a8e6c4', 0.35),
  };

  if (noColor) {
    return {
      palette: options.palette ?? DEFAULT_BRAND_PALETTE,
      gradient,
      hex,
      reset: '',
      ansi: Object.fromEntries(Object.keys(hex).map((k) => [k, ''])),
    };
  }

  return {
    palette: options.palette ?? DEFAULT_BRAND_PALETTE,
    gradient,
    hex,
    reset: RESET,
    ansi: {
      accent: ansiFg(hex.accent),
      accentAlt: ansiFg(hex.accentAlt),
      text: ansiFg(hex.text),
      title: ansiFg(hex.title, { bold: true }),
      dim: ansiFg(hex.dim),
      border: ansiFg(hex.border),
      muted: ansiFg(hex.muted),
      ok: ansiFg(hex.ok),
    },
  };
}

function bashDollarQuote(str) {
  return `$'${str.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\x1b/g, '\\033')}'`;
}

/**
 * Brand-aligned storage / usage bar for CLI tables (nebula palette).
 * @param {number} percent 0–100
 * @param {{ width?: number, showPercent?: boolean, verticalPad?: boolean, palette?: string, noColor?: boolean }} [options]
 */
export function formatProgressMeter(percent, options = {}) {
  const brand = getTerminalBrand({ palette: options.palette, noColor: options.noColor });
  const { ansi: c, reset } = brand;
  const width = options.width ?? 18;
  const showPercent = options.showPercent ?? true;
  const p = Math.max(0, Math.min(100, Number(percent) || 0));
  const filled = Math.min(width, Math.round((p / 100) * width));
  const empty = width - filled;

  const fillTone = p >= 92 ? c.accentAlt : c.accent;
  const bar =
    `${fillTone}${'█'.repeat(filled)}` +
    `${c.border}${'░'.repeat(empty)}` +
    reset;

  const pct = `${c.dim}${String(Math.round(p)).padStart(3)}%${reset}`;
  const core = showPercent ? `${bar} ${pct}` : bar;
  // One leading newline: hairline gap above the bar (same row as node data).
  if (options.verticalPad) {
    return `\n${core}`;
  }
  return core;
}

/**
 * Brand-aligned online / healthy indicator for CLI tables.
 * @param {boolean} isOk
 * @param {{ palette?: string, noColor?: boolean }} [options]
 */
export function formatStatusIcon(isOk, options = {}) {
  const brand = getTerminalBrand({ palette: options.palette, noColor: options.noColor });
  const { ansi: c, reset } = brand;
  const ok = Boolean(isOk);
  if (ok) {
    return `${c.ok}●${reset}`;
  }
  return `${c.muted}○${reset}`;
}

/** Emit bash assignments for `_knack_brand_*` (source via eval). */
export function formatBashBrandExports(brand = getTerminalBrand()) {
  const lines = [
    `_knack_brand_reset=${bashDollarQuote(brand.reset)}`,
    `_knack_brand_accent=${bashDollarQuote(brand.ansi.accent)}`,
    `_knack_brand_accent_alt=${bashDollarQuote(brand.ansi.accentAlt)}`,
    `_knack_brand_text=${bashDollarQuote(brand.ansi.text)}`,
    `_knack_brand_title=${bashDollarQuote(brand.ansi.title)}`,
    `_knack_brand_dim=${bashDollarQuote(brand.ansi.dim)}`,
    `_knack_brand_border=${bashDollarQuote(brand.ansi.border)}`,
    `_knack_brand_muted=${bashDollarQuote(brand.ansi.muted)}`,
    `_knack_brand_ok=${bashDollarQuote(brand.ansi.ok)}`,
  ];
  return lines.join('\n');
}
