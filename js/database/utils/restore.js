import path from 'path';
import { takeRight } from 'lodash-es';
import { exec } from 'child-process-promise';
import { paths } from '../../common.js';

const _lastNErrors = (logText, n = 2) => {
  return takeRight(logText.trim().split('\n'), n);
};

const restore = async ({ container = null, username = null, password = null }) => {
  const response = {
    success: true,
    data: {},
    errors: [],
  };

  if (!container) throw new Error('container name required');
  const backupFilePath = path.join(paths.backup, `${container}.gz`);

  try {
    // Build mongorestore command
    let restoreCmd = `docker exec -i ${container} mongorestore --archive --gzip --drop`;
    if (username && password) {
      restoreCmd += ` --username ${username} --password ${password} --authenticationDatabase admin`;
    }
    restoreCmd += ` < ${backupFilePath}`;

    // Execute restore
    const { stdout, stderr } = await exec(restoreCmd, { shell: true });
    if (!(stdout.includes('0 document(s) failed to restore') ||
      stderr.includes('0 document(s) failed to restore'))) {
      response.success = false;
      response.errors = _lastNErrors(stderr);
    }
    response.data = { container, source: backupFilePath };
    return response;
  } catch (error) {
    response.success = false;
    response.errors = [error?.message];
    return response;
  }
};

export default restore;
