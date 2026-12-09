import { describe, it, expect } from 'vitest';
import {
  workspaceTableRows,
  workerTableRows,
  gitCredentialTableRows,
  gitMapTableRows,
  hostTableRows,
} from './list-format.js';
import { formatCliListPanel } from '../theme/knack-cli-panel.js';
import { WORKSPACE_LIST_COLUMNS } from './list-format.js';

describe('list-format', () => {
  it('maps workspace rows for branded panels', () => {
    const rows = workspaceTableRows([
      { repo: 'knack', mapDir: 'p/knack', branch: 'main', workers: 2, dirty: true },
    ]);
    expect(rows[0]).toMatchObject({ Repo: 'knack', Dirty: '●', Workers: '2' });
  });

  it('renders a workspace list panel string', () => {
    const out = formatCliListPanel({
      tag: 'workspace',
      title: 'Workspaces',
      data: workspaceTableRows([
        { repo: 'knack', mapDir: 'projects/knack', branch: 'main', workers: 1, dirty: false },
      ]),
      columns: WORKSPACE_LIST_COLUMNS,
    });
    expect(out).toContain('Workspaces');
    expect(out).toContain('knack');
    expect(out).toContain('projects/knack');
  });

  it('formats git map and host rows', () => {
    expect(
      gitMapTableRows([
        {
          directory: 'work/foo',
          git_credential_ref: 'gh',
          repositories: [{ url: 'git@github.com:org/a.git' }],
        },
      ])[0]
    ).toMatchObject({ Directory: 'work/foo', Credential: 'gh' });

    expect(hostTableRows([{ name: 'prod', host: '1.2.3.4', username: 'ubuntu', portforwards: [] }])[0]).toMatchObject({
      Name: 'prod',
      Profiles: '0',
    });

    expect(workerTableRows([{ slug: 'feat-a', kind: 'feature', branch: 'main', dirty: false, ahead: 2, behind: 0 }])[0]).toMatchObject({
      Ahead: '+2',
    });
  });
});