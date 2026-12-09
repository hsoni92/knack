/**
 * Interactive Ink view for `knack status`.
 */
import { React, html, Box, Text, useInput, useApp, render } from './html.js';
import { BrandHeader, Card, StatusBadge, KeyHints, Spinner } from './components.js';
import { useKnackTheme, GLYPHS } from './theme.js';

const { useState } = React;

function verdictTone(verdict) {
  switch (verdict) {
    case 'current':
      return 'ok';
    case 'pull-available':
    case 'local-changes':
      return 'warn';
    case 'conflict':
      return 'err';
    default:
      return 'info';
  }
}

export function StatusApp({ initialStatus, onRefresh, interactive = true }) {
  const theme = useKnackTheme();
  const { exit } = useApp();
  const [status, setStatus] = useState(initialStatus);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  useInput(
    async (input, key) => {
      if (input === 'q' || key.escape) {
        exit();
        return;
      }
      if (input === 'r' && onRefresh && !refreshing) {
        setRefreshing(true);
        setError(null);
        try {
          const next = await onRefresh();
          setStatus(next);
        } catch (err) {
          setError(err?.message || String(err));
        } finally {
          setRefreshing(false);
        }
      }
    },
    { isActive: interactive }
  );

  const verdict = status?.verdict ?? 'unknown';
  const tone = verdictTone(verdict);
  const history = Array.isArray(status?.remoteHistory) ? status.remoteHistory.slice(0, 6) : [];

  return html`
    <${Box} flexDirection="column" paddingX=${1}>
      <${BrandHeader}
        tag="knack"
        title="status"
        subtitle="Appliance sync state, remote backup history & configuration"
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
          badge=${html`<${StatusBadge} tone=${tone} label=${String(verdict).toUpperCase()} theme=${theme} />`}
          theme=${theme}
        >
          <${Text} color=${theme.text}>${status?.summary ?? status?.message ?? 'No summary available.'}<//>
          ${status?.repo
            ? html`<${Text} color=${theme.dim}>Repo: ${status.repo}<//>`
            : null}
          ${status?.local?.lastSyncedAt
            ? html`<${Text} color=${theme.dim}>Last sync: ${status.local.lastSyncedAt}<//>`
            : null}
        <//>
      <//>

      <${Card} title="Remote Backup History" theme=${theme}>
        ${history.length === 0
          ? html`<${Text} color=${theme.dim}>No remote backups recorded yet.<//>`
          : history.map(
              (entry, idx) => html`
                <${Box} key=${entry.sha ?? idx} flexDirection="row" gap=${1}>
                  <${Text} color=${idx === 0 ? theme.accent : theme.dim}>
                    ${idx === 0 ? GLYPHS.info : GLYPHS.dot}
                  <//>
                  <${Text} color=${theme.text}>${String(entry.sha ?? '').slice(0, 7) || '───────'}<//>
                  <${Text} color=${theme.dim}>${entry.date ?? entry.timestamp ?? ''}<//>
                  <${Text} color=${theme.text}>${entry.message ?? ''}<//>
                <//>
              `
            )}
      <//>

      ${interactive
        ? html`<${KeyHints} hints=${[['r', 'refresh'], ['q', 'quit']]} theme=${theme} />`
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
