/**
 * Print a knack catalog (rail entries + header). Ink on TTY, ANSI elsewhere.
 */
import { formatCatalogOutput, renderCatalogInk } from './CatalogView.js';

/** @param {import('./CatalogView.js').CatalogView extends Function ? Parameters<CatalogView>[0] : never} options */
export function printKnackCatalog(options) {
  if (process.stdout.isTTY) {
    renderCatalogInk(options);
    return;
  }
  process.stdout.write(formatCatalogOutput(options));
}

export { formatCatalogOutput };