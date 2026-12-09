/**
 * Drop-in `ora`-compatible spinner backed by Ink in TTY mode.
 */
import ora from 'ora';
import { createInkWorkflowController } from './WorkflowApp.js';

/**
 * Create an `ora`-compatible spinner that renders with Ink on TTYs.
 * @param {string | { text?: string }} [options]
 */
export function knackSpinner(options = '') {
  const initialText = typeof options === 'string' ? options : options?.text ?? '';
  if (!process.stdout.isTTY) {
    return ora(options);
  }

  let currentText = initialText;
  let ctl = null;

  const ensureCtl = () => {
    if (!ctl) {
      ctl = createInkWorkflowController();
    }
    return ctl;
  };

  const api = {
    get text() {
      return currentText;
    },
    set text(val) {
      currentText = val ?? '';
      if (ctl) {
        ctl.start(currentText);
      }
    },
    start(text) {
      if (text !== undefined) currentText = text;
      ensureCtl().start(currentText);
      return api;
    },
    succeed(text) {
      const label = text ?? currentText;
      if (ctl) {
        ctl.succeed(label);
        ctl.unmount();
        ctl = null;
      } else {
        const c = ensureCtl();
        c.succeed(label);
        c.unmount();
        ctl = null;
      }
      return api;
    },
    fail(text) {
      const label = text ?? currentText;
      if (ctl) {
        ctl.fail(label);
        ctl.unmount();
        ctl = null;
      } else {
        const c = ensureCtl();
        c.fail(label);
        c.unmount();
        ctl = null;
      }
      return api;
    },
    info(text) {
      const label = text ?? currentText;
      const c = ensureCtl();
      c.skip(label);
      c.unmount();
      ctl = null;
      return api;
    },
    warn(text) {
      const label = text ?? currentText;
      const c = ensureCtl();
      c.skip(label);
      c.unmount();
      ctl = null;
      return api;
    },
    stop() {
      if (ctl) {
        ctl.unmount();
        ctl = null;
      }
      return api;
    },
    clear() {
      return api;
    },
  };

  return api;
}
