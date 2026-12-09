import { describe, it, expect } from 'vitest';
import { render } from 'ink-testing-library';
import { html } from './html.js';
import { StatusApp } from './StatusApp.js';
import { DashboardApp } from './DashboardApp.js';
import { WorkflowApp } from './WorkflowApp.js';
import { useKnackTheme } from './theme.js';
import { CatalogView } from './CatalogView.js';
import { workspaceTreeCatalog } from '../cli/catalog-views.js';

describe('Ink UI components', () => {
  it('renders StatusApp with sync verdict and remote history', () => {
    const { lastFrame } = render(
      html`<${StatusApp}
        interactive=${false}
        initialStatus=${{
          action: 'current',
          verdict: 'Appliance is up to date.',
          account: { username: 'hsoni92' },
          lastSync: { baseCommit: 'abc123456' },
          remote: {
            history: [
              { hash: 'abc123456', date: '2026-12-09T12:00:00Z', host: 'macbook' },
            ],
          },
        }}
      />`
    );
    const frame = lastFrame();
    expect(frame).toContain('knack');
    expect(frame).toContain('status');
    expect(frame).toContain('CURRENT');
    expect(frame).toContain('Appliance is up to date.');
    expect(frame).toContain('abc1234');
    expect(frame).toContain('macbook');
    expect(frame).toContain('this machine');
  });

  it('renders DashboardApp overview and tabs', () => {
    const { lastFrame } = render(
      html`<${DashboardApp}
        interactive=${false}
        initialSnapshot=${{
          generatedAt: '2026-12-09T12:00:00Z',
          internet: { online: true },
          repos: [{ name: 'knack', dirty: false, branch: 'main' }],
        }}
      />`
    );
    const frame = lastFrame();
    expect(frame).toContain('dashboard');
    expect(frame).toContain('ONLINE');
    expect(frame).toContain('Mapped repos: 1');
  });

  it('renders WorkflowApp completed steps and active spinner', () => {
    const theme = useKnackTheme({ noColor: true });
    const { lastFrame } = render(
      html`<${WorkflowApp}
        theme=${theme}
        items=${[
          { id: '1', kind: 'ok', label: 'Encrypting filesystem', detail: '1.2MB', durationMs: 420 },
        ]}
        active=${{ label: 'Pushing to GitHub', startTime: Date.now() }}
      />`
    );
    const frame = lastFrame();
    expect(frame).toContain('Encrypting filesystem');
    expect(frame).toContain('1.2MB');
    expect(frame).toContain('Pushing to GitHub');
  });

  it('renders CatalogView with nested workspace entries', () => {
    const entries = workspaceTreeCatalog([
      {
        workspace: {
          repo: 'knack',
          mapDir: 'projects/knack',
          branch: 'main',
          workers: 0,
          dirty: false,
        },
        workers: [],
      },
    ]);
    const { lastFrame } = render(
      html`<${CatalogView}
        tag="workspace"
        title="Workspaces"
        entries=${entries}
        noColor=${true}
      />`
    );
    const frame = lastFrame();
    expect(frame).toContain('workspace');
    expect(frame).toContain('knack');
    expect(frame).toContain('projects/knack');
  });
});
