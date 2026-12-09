/**
 * Interactive Ink view for `knack status`.
 */
import { React, html, Box, Text, useInput, useApp, render } from './html.js';
import { BrandHeader, Card, StatusBadge, KeyHints, Spinner } from './components.js';
import { useKnackTheme, GLYPHS } from './theme.js';

const { useState } = React;

function actionTone(action) {
  switch (action) {
    case 'current':
      return 'ok';
    case 'pull':
    case 'push':
      return 'warn';
    case 'conflict':
      return 'err';
    default:
      return 'info';
  }
}

function shortHash(hash) {
  return hash ? String(hash).slice(0, 7) : '───────';
}

export function StatusApp({ initialStatus, onRefresh, interactive = true }) {
  const theme = useKnackTheme();
  const { exit } = useApp();
  const [status, setStatus] = useState(initialStatus);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [showDetails, setShowDetails] = useState(false);

  const history = Array.isArray(status?.remote?.history) ? status.remote.history : [];

  useInput(
    async (input, key) => {
      if (input === 'q' || key.escape) {
        exit();
        return;
      }
      if (key.downArrow || input === 'j') {
        setSelectedIdx((i) => Math.min(Math.max(0, history.length - 1), i + 1));
        return;
      }
      if (key.upArrow || input === 'k') {
        setSelectedIdx((i) => Math.max(0, i - 1));
        return;
      }
      if (input === 'd' || key.return) {
        setShowDetails((v) => !v);
        return;
      }
      if (input === 'r' && onRefresh && !refreshing) {
        setRefreshing(true);
        setError(null);
        try {
          const next = await onRefresh();
          if (next) setStatus(next);
        } catch (err) {
          setError(err?.message || String(err));
        } finally {
          setRefreshing(false);
        }
      }
    },
    { isActive: interactive }
  );

  const action = status?.action ?? 'unknown';
  const tone = actionTone(action);
  const lastHash = status?.lastSync?.baseCommit;
  const accountUser = status?.account?.username;
  const subtitle = accountUser
    ? `${accountUser} · knack-appliance`
    : 'Appliance sync state, remote backup history & configuration';

  const visibleHistory = history.slice(0, 8);
  const selectedEntry = visibleHistory[selectedIdx];

  return html`
    <${Box} flexDirection="column" paddingX=${1}>
      <${BrandHeader}
        tag="knack"
        title="status"
        subtitle=${subtitle}
        theme=${theme}
      />

      ${refreshing
        ? html`<${Box} marginBottom=${1}><${Spinner} label="Refreshing sync state…" theme=${theme} /><//>`
        : null}

      ${error
        ? html`
            <${Box} marginBottom=${1}>
              <${Text} color=${theme.err}>${GLYPHS.err} ${error}<//>
            <//>
          `
        : null}

      <${Box} flexDirection="row" gap=${1} marginBottom=${1}>
        <${Card}
          title="Sync Verdict"
          badge=${html`<${StatusBadge} tone=${tone} label=${String(action).toUpperCase()} theme=${theme} />`}
          theme=${theme}
        >
          <${Text} color=${theme.text}>${status?.verdict ?? 'Unknown'}<//>
          ${status?.remote?.error
            ? html`<${Text} color=${theme.warn}>Remote: ${status.remote.error}<//>`
            : null}
          ${status?.autoSync
            ? html`
                <${Text} color=${theme.dim}>
                  Auto-sync: ${status.autoSync.enabled
                    ? `every ${status.autoSync.intervalMinutes}m`
                    : 'disabled'}
                <//>
              `
            : null}
          ${status?.credentials
            ? html`
                <${Text} color=${theme.dim}>
                  Credentials: token ${status.credentials.backupToken ? '✓' : '✗'} · key ${status.credentials.encryptionKey ? '✓' : '✗'}
                <//>
              `
            : null}
        <//>
      <//>

      <${Card} title=${`Remote Backup History (${history.length})`} theme=${theme}>
        ${visibleHistory.length === 0
          ? html`<${Text} color=${theme.dim}>No remote backups recorded yet.<//>`
          : visibleHistory.map((entry, idx) => {
              const isSelected = interactive && idx === selectedIdx;
              const isHere = Boolean(lastHash && entry.hash === lastHash);
              const when = entry.date ? new Date(entry.date).toLocaleString() : '—';
              const machine = entry.host ?? entry.author ?? '—';
              return html`
                <${Box} key=${entry.hash ?? idx} flexDirection="row" gap=${1}>
                  <${Text} color=${isSelected ? theme.accent : theme.dim}>
                    ${isSelected ? GLYPHS.arrow : idx === 0 ? GLYPHS.info : GLYPHS.dot}
                  <//>
                  <${Text} color=${isSelected ? theme.title : theme.text} bold=${isSelected}>
                    ${shortHash(entry.hash)}
                  <//>
                  <${Text} color=${theme.dim}>${when}<//>
                  <${Text} color=${theme.text}>${machine}<//>
                  ${isHere ? html`<${Text} color=${theme.ok}>◀ this machine<//>` : null}
                <//>
              `;
            })}
      <//>

      ${showDetails && (selectedEntry || status?.paths)
        ? html`
            <${Box} marginTop=${1}>
              <${Card} title="Details" theme=${theme}>
                ${selectedEntry
                  ? html`
                      <${Text} color=${theme.text}>Commit: ${selectedEntry.hash ?? '—'}<//>
                      <${Text} color=${theme.dim}>Machine: ${selectedEntry.host ?? selectedEntry.author ?? '—'}<//>
                    `
                  : null}
                ${status?.paths
                  ? html`
                      <${Text} color=${theme.dim}>Install: ${status.paths.installDir}<//>
                      <${Text} color=${theme.dim}>Filesystem: ${status.paths.filesystem}<//>
                    `
                  : null}
              <//>
            <//>
          `
        : null}

      ${interactive
        ? html`
            <${KeyHints}
              hints=${[
                ['↑/↓', 'select'],
                ['d', 'details'],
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
 * Render the interactive StatusApp in a TTY terminal.
 */
export async function runStatusInk(initialStatus, onRefresh) {
  const { waitUntilExit } = render(
    html`<${StatusApp} initialStatus=${initialStatus} onRefresh=${onRefresh} interactive=${true} />`,
    { exitOnCtrlC: true }
  );
  await waitUntilExit();
}
