import readline from 'readline';
import stripAnsi from 'strip-ansi';
import { search } from '@inquirer/prompts';
import { getTerminalBrand } from '../../theme/knack-brand.js';
import { formatCliPanel } from '../../theme/knack-cli-panel.js';
import { collectGuideEntries } from './collect-commands.js';
import { fuzzyFilter } from './fuzzy.js';

const MARGIN = '  ';

function visibleLen(value) {
  return stripAnsi(String(value ?? '')).length;
}

function truncate(value, width) {
  const str = String(value ?? '');
  if (visibleLen(str) <= width) return str;
  if (width <= 1) return '…';
  let out = '';
  for (const ch of str) {
    if (visibleLen(out + ch + '…') > width) break;
    out += ch;
  }
  return `${out}…`;
}

function pad(value, width) {
  const str = String(value ?? '');
  const gap = Math.max(0, width - visibleLen(str));
  return `${str}${' '.repeat(gap)}`;
}

function wrapLines(text, width) {
  const words = String(text ?? '').split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (next.length > width) {
      if (line) lines.push(line);
      line = word.length > width ? truncate(word, width) : word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function entryHaystack(entry) {
  return `${entry.command} ${entry.description} ${entry.examples.join(' ')} ${entry.options.map((o) => o.flags).join(' ')}`;
}

function renderDetail(entry, brand, width) {
  const { ansi: c, reset } = brand;
  const inner = Math.max(32, width - 6);
  const lines = [];

  lines.push(`${c.title}${entry.command}${reset}`);
  if (entry.description) {
    for (const row of wrapLines(entry.description, inner)) {
      lines.push(`${c.dim}${row}${reset}`);
    }
  }

  lines.push('');
  lines.push(`${c.accent}Examples${reset}`);
  for (const ex of entry.examples.slice(0, 5)) {
    lines.push(`${c.ok}●${reset} ${c.text}${ex}${reset}`);
  }

  if (entry.options.length) {
    lines.push('');
    lines.push(`${c.accent}Options${reset}`);
    for (const opt of entry.options.slice(0, 8)) {
      const flag = truncate(opt.flags, Math.min(28, inner));
      const desc = opt.description ? ` ${c.dim}— ${opt.description}${reset}` : '';
      lines.push(`  ${c.muted}${flag}${reset}${desc}`);
    }
    if (entry.options.length > 8) {
      lines.push(`${c.dim}  … and ${entry.options.length - 8} more (knack ${entry.key} --help)${reset}`);
    }
  }

  return lines;
}

function drawFrame({ brand, width, title, bodyLines, footer }) {
  const { ansi: c, reset } = brand;
  const inner = Math.max(24, width - 4);
  const top = `${MARGIN}${c.border}╭─ ${c.accent}knack${reset}${c.border} · ${c.title}${title}${reset}`;
  const rule = '─'.repeat(Math.max(8, inner - visibleLen(stripAnsi(title)) - 8));
  const out = [top, `${MARGIN}${c.border}╰${rule}╯${reset}`, ''];

  const borderSide = `${c.border}│${reset}`;
  for (const line of bodyLines) {
    out.push(`${MARGIN}${borderSide} ${pad(truncate(line, inner), inner)} ${borderSide}`);
  }

  if (footer) {
    out.push(`${MARGIN}${c.border}├${'─'.repeat(inner + 2)}┤${reset}`);
    out.push(`${MARGIN}${borderSide} ${pad(truncate(footer, inner), inner)} ${borderSide}`);
  }
  out.push(`${MARGIN}${c.border}╰${'─'.repeat(inner + 2)}╯${reset}`);
  return out.join('\n');
}

async function runGuideTui(entries) {
  const brand = getTerminalBrand();
  const { ansi: c, reset } = brand;

  let query = '';
  let selected = 0;
  let listScroll = 0;
  let raw = false;

  const cleanup = () => {
    if (raw) {
      process.stdin.setRawMode(false);
      process.stdin.pause();
      raw = false;
    }
    process.stdout.write('\x1b[?1049l');
  };

  const filtered = () =>
    fuzzyFilter(entries, query, entryHaystack).map((row) => row.item);

  const redraw = () => {
    const cols = process.stdout.columns || 80;
    const rows = process.stdout.rows || 24;
    const list = filtered();
    if (selected >= list.length) selected = Math.max(0, list.length - 1);

    const listHeight = Math.max(6, Math.floor(rows * 0.42));
    if (selected < listScroll) listScroll = selected;
    if (selected >= listScroll + listHeight) listScroll = selected - listHeight + 1;

    const searchLine = `${c.accent}⌕${reset} ${c.dim}Search${reset} ${c.text}${query}${reset}${c.muted}_${reset}`;
    const listLines = [];

    const visible = list.slice(listScroll, listScroll + listHeight);
    if (!list.length) {
      listLines.push(`${c.muted}No commands match “${query}”.${reset}`);
    }
    for (let i = 0; i < visible.length; i++) {
      const idx = listScroll + i;
      const entry = visible[i];
      const active = idx === selected;
      const pointer = active ? `${c.accent}›${reset}` : ' ';
      const cmd = active ? `${c.title}${entry.command}${reset}` : `${c.text}${entry.command}${reset}`;
      const desc = entry.description ? `${c.dim} — ${truncate(entry.description, cols - visibleLen(entry.command) - 12)}${reset}` : '';
      listLines.push(`${pointer} ${cmd}${desc}`);
    }

    const countLine = `${c.dim}${list.length} command${list.length === 1 ? '' : 's'}${query ? ` matching “${query}”` : ''}${reset}`;
    const listBody = [searchLine, '', ...listLines, '', countLine];

    const detailRows = Math.max(8, rows - listBody.length - 10);
    const current = list[selected];
    const detailBody = current
      ? renderDetail(current, brand, cols).slice(0, detailRows)
      : [`${c.dim}Select a command to preview usage.${reset}`];

    const hints = `${c.dim}↑↓ navigate   type to filter   esc clear   q quit${reset}`;
    const frameTop = drawFrame({
      brand,
      width: cols,
      title: 'command guide',
      bodyLines: listBody,
      footer: hints,
    });
    const frameDetail = drawFrame({
      brand,
      width: cols,
      title: current?.key ?? 'details',
      bodyLines: detailBody,
    });

    process.stdout.write(`\x1b[H\x1b[J${frameTop}\n\n${frameDetail}`);
  };

  process.stdout.write('\x1b[?1049h\x1b[2J\x1b[H');
  readline.emitKeypressEvents(process.stdin);
  process.stdin.setRawMode(true);
  process.stdin.resume();
  raw = true;

  const onResize = () => redraw();
  process.stdout.on('resize', onResize);

  redraw();

  await new Promise((resolve) => {
    const finish = () => {
      process.stdin.removeListener('keypress', onKeypress);
      process.stdout.off('resize', onResize);
      cleanup();
      resolve();
    };

    const onKeypress = (str, key) => {
      if (!key) return;
      if ((key.ctrl && key.name === 'c') || key.name === 'q') {
        finish();
        return;
      }
      if (key.name === 'up') {
        selected = Math.max(0, selected - 1);
        redraw();
        return;
      }
      if (key.name === 'down') {
        selected = Math.min(Math.max(0, filtered().length - 1), selected + 1);
        redraw();
        return;
      }
      if (key.name === 'pageup') {
        selected = Math.max(0, selected - 5);
        redraw();
        return;
      }
      if (key.name === 'pagedown') {
        selected = Math.min(Math.max(0, filtered().length - 1), selected + 5);
        redraw();
        return;
      }
      if (key.name === 'backspace') {
        query = query.slice(0, -1);
        selected = 0;
        listScroll = 0;
        redraw();
        return;
      }
      if (key.name === 'escape') {
        query = '';
        selected = 0;
        listScroll = 0;
        redraw();
        return;
      }
      if (key.name === 'return') {
        redraw();
        return;
      }
      if (str && !key.ctrl && !key.meta && key.name !== 'enter') {
        query += str;
        selected = 0;
        listScroll = 0;
        redraw();
      }
    };

    process.stdin.on('keypress', onKeypress);
  });
}

function printEntryPanel(entry) {
  const panel = formatCliPanel({
    tag: 'guide',
    title: entry.command,
    subtitle: entry.description,
    bullets: entry.examples.map((text) => ({ tone: 'accent', text })),
    fields: entry.options.slice(0, 6).map((opt) => ({
      label: opt.flags,
      value: opt.description || '—',
      dim: !opt.description,
    })),
    footer: `knack ${entry.key} --help`,
  });
  process.stdout.write(`${panel}\n`);
}

async function runGuidePrompt(entries) {
  const brand = getTerminalBrand();
  process.stdout.write(
    `\n${MARGIN}${brand.ansi.title}Knack command guide${brand.reset} ${brand.ansi.dim}(non-interactive — pick a command)${brand.reset}\n\n`,
  );

  for (;;) {
    const picked = await search({
      message: 'Search commands (esc to exit)',
      source: async (input) => {
        const list = fuzzyFilter(entries, input ?? '', entryHaystack).map((row) => row.item);
        return list.slice(0, 50).map((entry) => ({
          name: entry.description ? `${entry.command} — ${entry.description}` : entry.command,
          value: entry,
          description: entry.examples[0],
        }));
      },
    });

    if (!picked) break;
    printEntryPanel(picked);
    process.stdout.write('\n');
  }
}

export async function runKnackGuide() {
  const entries = await collectGuideEntries();
  if (!entries.length) {
    throw new Error('No commands found in registrar tree.');
  }

  if (process.stdin.isTTY && process.stdout.isTTY) {
    await runGuideTui(entries);
    return;
  }

  await runGuidePrompt(entries);
}