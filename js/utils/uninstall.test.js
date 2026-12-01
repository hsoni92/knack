import { describe, it, expect } from 'vitest';
import { stripKnackShellBlock } from './uninstall.js';

describe('stripKnackShellBlock', () => {
  it('removes the injected knack() block and preserves surrounding lines', () => {
    const input = `export FOO=1

# Knack CLI (dual-mode: bare knack loads shell; knack <cmd> runs Node CLI)
# ----------
function knack() {
  export RC_DIR="\${KNACK_INSTALL_DIR:-$HOME/.knack}"
  node "$RC_DIR/js/cli-middleware.js" "$@"
}
# ----------

export BAR=2
`;
    const { content, changed } = stripKnackShellBlock(input);
    expect(changed).toBe(true);
    expect(content).toBe(`export FOO=1

export BAR=2
`);
  });

  it('returns unchanged when no block is present', () => {
    const input = 'export FOO=1\n';
    const { content, changed } = stripKnackShellBlock(input);
    expect(changed).toBe(false);
    expect(content).toContain('export FOO=1');
  });
});