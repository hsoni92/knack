#!/usr/bin/env node
import { formatUpdatePanel } from '../theme/knack-cli-panel.js';

function readArg(name) {
  const i = process.argv.indexOf(name);
  if (i === -1 || i + 1 >= process.argv.length) return '';
  return process.argv[i + 1];
}

const panel = formatUpdatePanel({
  branch: readArg('--branch'),
  osName: readArg('--os'),
  userName: readArg('--user'),
  build: readArg('--build'),
  when: readArg('--when'),
  fsState: readArg('--fs-state'),
});

process.stdout.write(panel);
