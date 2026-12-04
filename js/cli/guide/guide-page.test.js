import { describe, expect, it } from 'vitest';
import { buildGuidePage } from './guide-page.js';

describe('buildGuidePage', () => {
  it('embeds entries and search UI', async () => {
    const html = await buildGuidePage([
      {
        key: 'guide',
        command: 'knack guide',
        description: 'Open manual',
        options: [],
        examples: ['knack guide'],
      },
    ]);
    expect(html).toContain('knack guide');
    expect(html).toContain('id="search"');
    expect(html).toContain('Open manual');
    expect(html).toContain('<svg');
    expect(html).toContain('id="results"');
  });
});