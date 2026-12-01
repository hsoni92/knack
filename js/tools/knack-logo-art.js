/**
 * Shared KNACK block art (oh-my-logo palette + cfonts via oh-my-logo dependency).
 */
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
import { resolveColors } from 'oh-my-logo';
import { DEFAULT_BRAND_PALETTE } from '../theme/knack-brand.js';

const require = createRequire(import.meta.url);

function loadCfonts() {
  const omlDir = path.dirname(fileURLToPath(import.meta.resolve('oh-my-logo')));
  return require(require.resolve('cfonts', { paths: [omlDir] }));
}

export const KNACK_LOGO_TEXT = 'KNACK';

export const DEFAULT_LOGO_OPTIONS = {
  palette: DEFAULT_BRAND_PALETTE,
  font: 'block',
  letterSpacing: 1,
};

export function resolveKnackLogoPalette(paletteInput = DEFAULT_BRAND_PALETTE) {
  return resolveColors(
    paletteInput.includes('#')
      ? paletteInput
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean)
      : paletteInput
  );
}

export function renderKnackBlockArt(
  text = KNACK_LOGO_TEXT,
  { font = 'block', letterSpacing = 1 } = {}
) {
  const CFonts = loadCfonts();
  const result = CFonts.render(text, {
    font,
    align: 'left',
    colors: ['system'],
    backgroundColor: 'transparent',
    letterSpacing,
    lineHeight: 1,
    space: true,
    maxLength: 0,
  });
  if (!result?.string) {
    throw new Error('Failed to render block art');
  }
  return result.string.replace(/\r\n/g, '\n').replace(/\n+$/g, '\n');
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function mixHex(colorA, colorB, t) {
  const A = hexToRgb(colorA);
  const B = hexToRgb(colorB);
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(A.r + (B.r - A.r) * t);
  const g = clamp(A.g + (B.g - A.g) * t);
  const blue = clamp(A.b + (B.b - A.b) * t);
  return `#${[r, g, blue].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

export function colorAtGradient(colors, t) {
  if (!colors?.length) {
    return '#654ea3';
  }
  if (colors.length === 1) {
    return colors[0];
  }
  const clamped = Math.max(0, Math.min(1, t));
  const span = (colors.length - 1) * clamped;
  const i = Math.min(Math.floor(span), colors.length - 2);
  return mixHex(colors[i], colors[i + 1], span - i);
}

const INK = /[^\s]/;

/**
 * @param {string} art
 * @param {string[]} colors
 * @param {{ cell?: number, padX?: number, padY?: number, lighten?: number }} [options]
 */
export function blockArtToSvg(art, colors, options = {}) {
  const cell = options.cell ?? 5;
  const padX = options.padX ?? 8;
  const padY = options.padY ?? 8;
  const lighten = options.lighten ?? 0;

  const lines = art.split('\n');
  const contentLines = lines.filter((line) => line.trim().length > 0);
  const rowCount = Math.max(contentLines.length, 1);
  let contentLineIndex = 0;

  const rects = [];
  for (let y = 0; y < lines.length; y += 1) {
    const line = lines[y];
    if (!line.trim()) {
      continue;
    }
    const rowColor = colorAtGradient(
      colors,
      rowCount === 1 ? 0 : contentLineIndex / (rowCount - 1)
    );
    const fill = lighten > 0 ? mixHex(rowColor, '#ffffff', lighten) : rowColor;
    contentLineIndex += 1;

    for (let x = 0; x < line.length; x += 1) {
      if (!INK.test(line[x])) {
        continue;
      }
      const px = padX + x * cell;
      const py = padY + y * cell;
      rects.push(
        `<rect x="${px}" y="${py}" width="${cell}" height="${cell}" fill="${fill}"/>`
      );
    }
  }

  const maxCols = lines.reduce((m, line) => Math.max(m, line.length), 0);
  const width = padX * 2 + maxCols * cell;
  const height = padY * 2 + lines.length * cell;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${KNACK_LOGO_TEXT}">`,
  ...rects,
    '</svg>',
  ].join('\n');
}

export function buildKnackLogoSvg({ palette = DEFAULT_BRAND_PALETTE, lighten = 0 } = {}) {
  const colors = resolveKnackLogoPalette(palette);
  const art = renderKnackBlockArt();
  return blockArtToSvg(art, colors, { lighten });
}