import path from 'path';
import { exec } from 'child-process-promise';
import fse from 'fs-extra';
const { ensureDirSync } = fse;
import { paths, listFiles } from '../../common.js';

export const listBackups = async () => {
  const items = await listFiles(paths.backup);
  return items.filter(item => item.includes('mongo-') && item.endsWith('.gz'))
    .map(item => ({ name: path.basename(item), path: item }));
};

const backup = async ({ container = null, username = null, password = null }) => {
  if (!container) throw new Error('container name required');

  try {
    ensureDirSync(paths.backup);
    const backupFile = path.join(paths.backup, `${container}.gz`);;

    // Build mongodump command
    let dumpCmd = `docker exec ${container} mongodump --archive --gzip`;
    if (username && password) {
      dumpCmd += ` --username ${username} --password ${password} --authenticationDatabase admin`;
    }
    dumpCmd += ` > ${backupFile}`;

    // Execute backup
    await exec(dumpCmd, { shell: true });
    return ({ container, path: backupFile, success: true });
  } catch (error) {
    console.error(`backup failed: ${error.message}`);
    return ({ container, path: null, success: false });
  }
};

export default backup;
