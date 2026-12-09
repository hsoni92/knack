import { createCliWorkflow } from '../theme/knack-cli-workflow.js';
import { formatBackupPanel, formatErrorPanel, formatRestorePanel } from '../theme/knack-cli-panel.js';
import {
  backup,
  backupRestoreErrorHints,
  describeBackupRestoreError,
  restore,
} from './backup-restore.js';

const BACKUP_LABELS = {
  archive: 'Archiving filesystem',
  encrypt: 'Encrypting backup',
  clone: 'Cloning knack-appliance',
  stage: 'Staging backup.enc',
  push: 'Pushing to GitHub',
  validate: 'Verifying remote',
};

const RESTORE_LABELS = {
  fetch: 'Fetching backup repository',
  decrypt: 'Decrypting backup.enc',
  extract: 'Extracting to filesystem',
};

/** Run restore with the same step labels/spinners as `knack restore`. */
export async function restoreWithWorkflow(wf, options = {}) {
  const onStep = wireSteps(wf, RESTORE_LABELS);
  return restore({ ...options, onStep, quiet: true });
}

function wireSteps(wf, labels) {
  const active = new Map();
  return (event) => {
    const label = labels[event.phase] || event.phase;
    if (event.state === 'start') {
      active.set(event.phase, label);
      wf.start(label);
      return;
    }
    if (event.state === 'done') {
      let detail;
      if (event.detail?.bytes) {
        const kb = Math.round(event.detail.bytes / 1024);
        detail = `${kb} KB`;
      }
      if (event.detail?.branch) {
        detail = event.detail.branch;
      }
      wf.succeed(label, detail);
      active.delete(event.phase);
    }
  };
}

export async function runBackupCli(options = {}) {
  const wf = createCliWorkflow();
  try {
    await wf.printLogo();
    wf.printHeader({
      tag: 'backup',
      title: 'Encrypted appliance backup',
      subtitle: 'Archive filesystem → encrypt → push to knack-appliance',
    });

    const onStep = wireSteps(wf, BACKUP_LABELS);
    const result = await backup({ onStep, force: options.force });
    const when = new Date().toLocaleString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    wf.printSummary(
      formatBackupPanel({
        remotePath: result.path,
        when,
        bytesLabel: result.encryptedLabel,
      }),
    );
    return result;
  } catch (err) {
    wf.printSummary(
      formatErrorPanel({
        tag: 'backup',
        title: 'Backup failed',
        message: err?.message || String(err),
      }),
    );
    throw err;
  }
}

export async function runRestoreCli(options = {}) {
  const wf = createCliWorkflow();
  try {
    await wf.printLogo();
    wf.printHeader({
      tag: 'restore',
      title: 'Restore appliance filesystem',
      subtitle: 'Pull backup.enc → decrypt → extract',
    });

    const result = await restoreWithWorkflow(wf, options);
    wf.printSummary(
      formatRestorePanel({
        targetDir: result.targetDir,
      }),
    );
    return result;
  } catch (err) {
    wf.printSummary(
      formatErrorPanel({
        tag: 'restore',
        title: 'Restore failed',
        message: describeBackupRestoreError(err),
        hints: backupRestoreErrorHints(err),
      }),
    );
    throw err;
  }
}