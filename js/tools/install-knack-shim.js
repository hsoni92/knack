#!/usr/bin/env node
/**
 * Install the `knack` PATH shim (~/.local/bin/knack) so non-interactive
 * shells — cron-server jobs — can run `knack <cmd>`.
 */
import prettyjson from 'prettyjson';
import { ensureKnackShim } from '../utils/knackShim.js';

const result = await ensureKnackShim();
console.log(prettyjson.render(result));
if (!result.onPath) {
  process.exit(1);
}
