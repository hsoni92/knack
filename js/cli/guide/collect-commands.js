import { Command } from 'commander';
import { loadAllRegistrars } from '../lib.js';
import { getGuideExamples } from './examples.js';

/**
 * @typedef {object} GuideEntry
 * @property {string} key
 * @property {string} command
 * @property {string} description
 * @property {{ flags: string, description: string }[]} options
 * @property {string[]} examples
 */

/**
 * @param {import('commander').Command} cmd
 * @param {string[]} prefix
 * @returns {GuideEntry[]}
 */
function walkCommand(cmd, prefix = []) {
  /** @type {GuideEntry[]} */
  const entries = [];
  for (const sub of cmd.commands ?? []) {
    const name = sub.name();
    if (name === 'help') continue;

    const parts = [...prefix, name];
    const key = parts.join(' ');
    const options = (sub.options ?? [])
      .filter((opt) => !opt.hidden)
      .map((opt) => ({
        flags: opt.flags,
        description: String(opt.description ?? '').trim(),
      }));

    entries.push({
      key,
      command: `knack ${key}`,
      description: String(sub.description?.() ?? '').trim(),
      options,
      examples: getGuideExamples(key),
    });

    entries.push(...walkCommand(sub, parts));
  }
  return entries;
}

/** Build guide entries from the live Commander registrar tree. */
export async function collectGuideEntries() {
  const program = new Command();
  program.name('knack').description('Knack CLI');
  await loadAllRegistrars(program);

  const entries = walkCommand(program, []);
  const byKey = new Map();
  for (const entry of entries) {
    if (!byKey.has(entry.key)) byKey.set(entry.key, entry);
  }
  return [...byKey.values()].sort((a, b) => a.key.localeCompare(b.key));
}