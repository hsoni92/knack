/**
 * Interactive Ink view for `knack dashboard`.
 */
import { React, html, Box, Text, useInput, useApp, render } from './html.js';
import { BrandHeader, Card, StatusBadge, KeyHints, Spinner } from './components.js';
import { useKnackTheme, GLYPHS } from './theme.js';

const { useState } = React;

const TABS = ['Overview', 'Repos', 'System'];

export function DashboardApp({ initialSnapshot, onRefresh, interactive = true }) {
  const theme = useKnackTheme();
  const { exit } = useApp();
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [tabIndex, setTabIndex] = useState(0);
  const [selectedRow, setSelectedRow] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const repos = Array.isArray(snapshot?.repos) ? snapshot.repos : [];

  useInput(
    async (input, key) => {
      if (input === 'q' || key.escape) {
        exit();
        return;
      }
      if (key.rightArrow || input === 'l') {
        setTabIndex((i) => (i + 1) % TABS.length);
        setSelectedRow(0);
        return;
      }
      if (key.leftArrow || input === 'h') {
        setTabIndex((i) => (i - 1 + TABS.length) % TABS.length);
        setSelectedRow(0);
        return;
      }
      if (key.downArrow || input === 'j') {
        setSelectedRow((r) => Math.min(Math.max(0, repos.length - 1), r + 1));
        return;
      }
      if (key.upArrow || input === 'k') {
        setSelectedRow((r) => Math.max(0, r - 1));
        return;
      }
      if (input === 'r' && onRefresh && !refreshing) {
        setRefreshing(true);
        try {
          const next = await onRefresh();
          if (next) setSnapshot(next);
        } finally {
          setRefreshing(false);
        }
      }
    },
    { isActive: interactive }
  );

  const online = snapshot?.internet?.online ?? snapshot?.online;
  const generatedAt = snapshot?.generatedAt ?? snapshot?.updatedAt ?? 'just now';

  return html`
    <${Box} flexDirection="column" paddingX=${1}>
      <${BrandHeader}
        tag="knack"
        title="dashboard"
        subtitle=${`Snapshot: ${generatedAt}`}
        theme=${theme}
      />

      <${Box} flexDirection="row" gap=${2} marginBottom=${1}>
        ${TABS.map((name, idx) => {
          const active = idx === tabIndex;
          return html`
            <${Text}
              key=${name}
              color=${active ? theme.accent : theme.dim}
              bold=${active}
              underline=${active}
            >
              ${name}
            <//>
          `;
        })}
        ${refreshing ? html`<${Spinner} label="Refreshing…" theme=${theme} showElapsed=${false} />` : null}
      <//>

      ${tabIndex === 0
        ? html`
            <${Box} flexDirection="row" gap=${1}>
              <${Card}
                title="Connectivity"
                badge=${html`<${StatusBadge}
                  tone=${online === false ? 'err' : 'ok'}
                  label=${online === false ? 'OFFLINE' : 'ONLINE'}
                  theme=${theme}
                />`}
                theme=${theme}
              >
                <${Text} color=${theme.text}>
                  Mapped repos: ${repos.length}
                <//>
                <${Text} color=${theme.dim}>
                  Dirty repos: ${repos.filter((r) => r.dirty).length}
                <//>
              <//>
            <//>
          `
        : null}

      ${tabIndex === 1
        ? html`
            <${Card} title=${`Mapped Repositories (${repos.length})`} theme=${theme}>
              ${repos.length === 0
                ? html`<${Text} color=${theme.dim}>No mapped repositories in snapshot.<//>`
                : repos.slice(0, 12).map((repo, idx) => {
                    const isSelected = idx === selectedRow;
                    return html`
                      <${Box} key=${repo.name ?? repo.path ?? idx} flexDirection="row" gap=${1}>
                        <${Text} color=${isSelected ? theme.accent : theme.dim}>
                          ${isSelected ? GLYPHS.arrow : ' '}
                        <//>
                        <${Text} color=${isSelected ? theme.title : theme.text} bold=${isSelected}>
                          ${repo.name ?? repo.path ?? 'repo'}
                        <//>
                        <${Text} color=${repo.dirty ? theme.warn : theme.ok}>
                          ${repo.dirty ? 'dirty' : 'clean'}
                        <//>
                        ${repo.branch
                          ? html`<${Text} color=${theme.dim}>(${repo.branch})<//>`
                          : null}
                      <//>
                    `;
                  })}
            <//>
          `
        : null}

      ${tabIndex === 2
        ? html`
            <${Card} title="Appliance Environment" theme=${theme}>
              <${Text} color=${theme.text}>Node: ${process.version}<//>
              <${Text} color=${theme.text}>Platform: ${process.platform} (${process.arch})<//>
              <${Text} color=${theme.dim}>CWD: ${process.cwd()}<//>
            <//>
          `
        : null}

      ${interactive
        ? html`
            <${KeyHints}
              hints=${[
                ['←/→', 'tabs'],
                ['↑/↓', 'select'],
                ['r', 'refresh'],
                ['q', 'quit'],
              ]}
              theme=${theme}
            />
          `
        : null}
    <//>
  `;
}

/**
 * Render the interactive DashboardApp in a TTY terminal.
 */
export async function runDashboardInk(initialSnapshot, onRefresh) {
  const { waitUntilExit } = render(
    html`<${DashboardApp} initialSnapshot=${initialSnapshot} onRefresh=${onRefresh} interactive=${true} />`,
    { exitOnCtrlC: true }
  );
  await waitUntilExit();
}
