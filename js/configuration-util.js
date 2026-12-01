import path from 'path';
import fse from 'fs-extra';

import { Command } from 'commander';
import { promptInput, paths, envJson, responseSchema } from './common.js';
const { writeFileSync } = fse;

const setup = async () => {
  for (const [key, currentValue] of Object.entries(envJson)) {
    const answer = await promptInput(`${key} [${currentValue || ''}]: `);
    envJson[key] = answer.trim() || currentValue || '';
  }
  console.log('updated .env:', envJson);
  const envString = Object.entries(envJson).map(([key, value]) => `${key}=${value}`).join('\n');
  writeFileSync(path.join(paths.base, '.env'), envString);
  process.exit(0);
};

const validate = async ({ quiet = false } = {}) => {
  const response = responseSchema();
  const requiredKeys = Object.keys(envJson);
  const missing = requiredKeys.filter((key) => envJson[key] === undefined);
  if (missing.length) {
    response.success = false;
    response.errors = [`missing required keys in envJson: ${missing.join(', ')}`];
    console.error(response.errors.join('\n'));
    process.exit(1);
  }
  if (!quiet) {
    console.log('Configuration OK (.env keys present).');
  }
  process.exit(0);
};

const program = new Command();

program
  .name('cli-tool')
  .description('CLI for project setup')
  .version('1.0.0');

program
  .command('setup')
  .description('Setup local configuration')
  .action(async () => {
    await setup();
  });

program
  .command('validate')
  .description('Validate configuration')
  .option('-q, --quiet', 'No output on success')
  .action(async (opts) => {
    await validate({ quiet: Boolean(opts.quiet) });
  });

program.parseAsync(process.argv);