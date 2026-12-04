import { describe, expect, it } from 'vitest';
import { fuzzyFilter, fuzzyMatch } from './fuzzy.js';

describe('guide fuzzy search', () => {
  it('matches subsequence queries', () => {
    expect(fuzzyMatch('ws add', 'knack workspace worker add')).not.toBeNull();
    expect(fuzzyMatch('zzzz', 'knack backup')).toBeNull();
  });

  it('ranks closer command names higher', () => {
    const items = [
      { command: 'knack git map-add' },
      { command: 'knack workspace worker add' },
    ];
    const ranked = fuzzyFilter(items, 'worker add', (i) => i.command);
    expect(ranked[0].item.command).toBe('knack workspace worker add');
  });
});