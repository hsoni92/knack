import { describe, it, expect } from 'vitest';
import {
  workspaceTreeCatalog,
  workspaceFlatCatalog,
  gitMapCatalog,
  gitCredentialCatalog,
  hostCatalog,
  allWorkersCatalog,
} from './catalog-views.js';
import { formatCatalogOutput } from '../ui/catalog.js';

describe('catalog-views', () => {
  it('builds nested workspace tree entries with full map paths', () => {
    const entries = workspaceTreeCatalog([
      {
        workspace: {
          repo: 'knack',
          mapDir: 'projects/github/hsoni92/knack',
          branch: 'main',
          workers: 1,
          dirty: false,
        },
        workers: [
          {
            slug: 'feat-a',
            kind: 'feature',
            branch: 'main',
            dirty: false,
            ahead: 0,
            behind: 0,
          },
        ],
      },
    ]);
    expect(entries[0].title).toBe('knack');
    expect(entries[0].lines?.[0]).toContain('projects/github/hsoni92/knack');
    expect(entries[0].children?.[0].title).toBe('feat-a');
  });

  it('renders git map repo URLs without table truncation', () => {
    const entries = gitMapCatalog([
      {
        id: '1',
        directory: 'work/repos',
        git_credential_ref: 'gh',
        repositories: [{ url: 'git@github.com:org/very-long-repository-name.git', base_branch: 'main' }],
      },
    ]);
    expect(entries[0].lines?.[0]).toContain('very-long-repository-name.git');
    const out = formatCatalogOutput({
      tag: 'git',
      title: 'Git map',
      entries,
      noColor: true,
    });
    expect(out).toContain('very-long-repository-name.git');
    expect(out).not.toContain('…');
  });

  it('groups workers by repo with section headings', () => {
    const entries = allWorkersCatalog([
      { repo: 'b', slug: 'w1', kind: 'feature', branch: 'main', dirty: false, ahead: 0, behind: 0 },
      { repo: 'a', slug: 'w2', kind: 'bugfix', branch: 'dev', dirty: true, ahead: 1, behind: 0 },
    ]);
    expect(entries[0].type).toBe('section');
    expect(entries[0].title).toBe('a');
    expect(workspaceFlatCatalog([{ repo: 'x', mapDir: '/long/path', branch: 'main', workers: 0, dirty: false }])[0]
      .lines[0]).toContain('/long/path');
    expect(gitCredentialCatalog([{ name: 'gh', username: 'me', id: 'abcd-1234' }])[0].meta).toBe('@me');
    expect(hostCatalog([{ name: 'prod', host: '10.0.0.1', username: 'root', portforwards: [{}] }])[0].lines[0]).toContain(
      '1 portforward'
    );
  });
});