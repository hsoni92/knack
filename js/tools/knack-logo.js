#!/usr/bin/env node
/**
 * Solid gradient KNACK banner via oh-my-logo (filled block mode).
 */
import { renderFilled, resolveColors } from 'oh-my-logo';
import { DEFAULT_BRAND_PALETTE } from '../theme/knack-brand.js';

const paletteInput = process.env.KNACK_LOGO_PALETTE || DEFAULT_BRAND_PALETTE;
const font = process.env.KNACK_LOGO_FONT || 'block';
const direction = process.env.KNACK_LOGO_DIRECTION || 'vertical';
const letterSpacing = Number.parseInt(process.env.KNACK_LOGO_SPACING || '1', 10);

let palette;
try {
  palette = resolveColors(
    paletteInput.includes('#')
      ? paletteInput
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean)
      : paletteInput
  );
} catch (err) {
  console.error(err?.message ?? err);
  process.exit(1);
}

try {
  await renderFilled('KNACK', {
    palette,
    font,
    direction,
    letterSpacing: Number.isFinite(letterSpacing) ? letterSpacing : 1,
  });
} catch (err) {
  console.error(err?.message ?? err);
  process.exit(1);
}