/**
 * Branded step runner (ora + rail) for long-running Knack commands.
 */
import path from 'path';
import { execa } from 'execa';
import ora from 'ora';
import { getTerminalBrand } from './knack-brand.js';
import { paths } from '../common.js';
import { createInkWorkflowController } from '../ui/WorkflowApp.js';

const MARGIN = '  ';

/**
 * @param {{ palette?: string, noColor?: boolean }} [options]
 */
export function createCliWorkflow(options = {}) {
  const brand = getTerminalBrand(options);
  const { ansi: c, reset } = brand;
  const rail = `${c.border}│${reset}`;
  const prefixText = () => `${MARGIN}${rail} `;
  const useInk = Boolean(process.stdout.isTTY) && options.ink !== false;
  const inkCtl = useInk ? createInkWorkflowController(options) : null;
  /** @type {import('ora').Ora | null} */
  let currentSpinner = null;

  function clearSpinnerLine() {
    if (!currentSpinner) return;
    currentSpinner.stop();
    if (process.stdout.isTTY) {
      currentSpinner.clear();
    }
    currentSpinner = null;
  }

  const stopSpinner = () => {
    clearSpinnerLine();
  };

  async function printLogo() {
    const logoScript = path.join(paths.base, 'js/tools/knack-logo.js');
    try {
      await execa('node', [logoScript], { stdio: 'inherit', cwd: paths.base });
      process.stdout.write('\n');
    } catch {
      process.stdout.write(`\n${MARGIN}${c.accent}KNACK${reset}\n\n`);
    }
  }

  function printHeader({ tag = 'knack', title, subtitle }) {
    if (inkCtl) {
      inkCtl.pushHeader({ tag, title, subtitle });
      return;
    }
    const inner = `${c.accent}${tag}${reset}${c.border} · ${c.title}${title}${reset}`;
    const rule = '─'.repeat(Math.max(24, title.length + tag.length + 6));
    process.stdout.write(`\n${MARGIN}${c.border}╭─ ${inner}\n`);
    if (subtitle) {
      process.stdout.write(`${prefixText()}${c.dim}${subtitle}${reset}\n`);
    }
    process.stdout.write(`${MARGIN}${c.border}╰${rule}╯${reset}\n\n`);
  }

  function start(label) {
    if (inkCtl) {
      inkCtl.start(label);
      return;
    }
    stopSpinner();
    const tty = Boolean(process.stdout.isTTY);
    currentSpinner = ora({
      text: label,
      prefixText: prefixText(),
      spinner: 'dots',
      color: 'cyan',
      isSilent: !tty,
    }).start();
    if (!tty) {
      process.stdout.write(`${prefixText()}${c.dim}… ${label}${reset}\n`);
    }
  }

  function succeed(label, detail) {
    if (inkCtl) {
      inkCtl.succeed(label, detail);
      return;
    }
    clearSpinnerLine();
    const detailStr = detail ? `  ${c.dim}${detail}${reset}` : '';
    process.stdout.write(`${prefixText()}${c.ok}✓${reset} ${c.text}${label}${reset}${detailStr}\n`);
  }

  function skip(label, detail) {
    if (inkCtl) {
      inkCtl.skip(label, detail);
      return;
    }
    stopSpinner();
    const detailStr = detail ? `  ${c.dim}${detail}${reset}` : '';
    process.stdout.write(`${prefixText()}${c.muted}○${reset} ${c.dim}${label}${reset}${detailStr}\n`);
  }

  function fail(label, err) {
    if (inkCtl) {
      inkCtl.fail(label);
      inkCtl.unmount();
      if (err) throw err;
      return;
    }
    clearSpinnerLine();
    process.stdout.write(`${prefixText()}${c.accentAlt}✗${reset} ${c.text}${label}${reset}\n`);
    if (err) throw err;
  }

  async function run(label, fn, detail) {
    start(label);
    try {
      const result = await fn();
      const d = typeof detail === 'function' ? detail(result) : detail;
      succeed(label, d);
      return result;
    } catch (err) {
      fail(label, err);
      return undefined;
    }
  }

  function printSummary(panelString) {
    if (inkCtl) {
      inkCtl.unmount();
    }
    stopSpinner();
    process.stdout.write(panelString);
  }

  return {
    brand,
    printLogo,
    printHeader,
    start,
    succeed,
    skip,
    fail,
    run,
    printSummary,
    prefixText,
  };
}