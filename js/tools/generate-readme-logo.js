#!/usr/bin/env node
/**
 * Regenerate README banner SVGs (same oh-my-logo nebula block KNACK as the CLI).
 */
import path from 'path';
import fs from 'fs-extra';
import { fileURLToPath } from 'url';
import { buildKnackLogoSvg } from './knack-logo-art.js';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const brandDir = path.join(repoRoot, 'brand');

await fs.ensureDir(brandDir);

const files = [
  { name: 'knack-readme-banner.svg', options: {} },
  { name: 'knack-readme-banner-dark.svg', options: {} },
];

for (const { name, options } of files) {
  const svg = buildKnackLogoSvg(options);
  const out = path.join(brandDir, name);
  await fs.writeFile(out, `${svg}\n`, 'utf8');
  console.log(`Wrote ${path.relative(repoRoot, out)}`);
}