import fs from 'fs-extra';
import path from 'path';
import { first } from 'lodash-es';
import { input, select } from '@inquirer/prompts';
import SftpClient from 'ssh2-sftp-client';
import { toAbsolutePath } from '../common.js';
import { HostManager } from './hostManager.js';

const formatHostChoiceLabel = (host) => `${host.name} (${host.host})`;

const resolveSingleFilePathArg = async (nameArg, localPathArg) => {
  const name = String(nameArg || '').trim();
  const localPath = String(localPathArg || '').trim();
  if (localPath || !name) {
    return { hostAlias: name, localPath };
  }
  const candidate = toAbsolutePath(name);
  if (!candidate) {
    return { hostAlias: name, localPath: '' };
  }
  const exists = await fs.pathExists(candidate);
  if (!exists) {
    return { hostAlias: name, localPath: '' };
  }
  const stat = await fs.stat(candidate);
  if (!stat.isFile()) {
    return { hostAlias: name, localPath: '' };
  }
  return { hostAlias: '', localPath: candidate };
};

class HostTransferManager {
  constructor() {
    this.hostManager = new HostManager();
  }

  async resolveHostOrThrow(hostAlias) {
    const alias = String(hostAlias || '').trim();
    if (!alias) {
      throw new Error('Host alias is required.');
    }
    const matchedHosts = await this.hostManager.findByName(alias);
    if (!matchedHosts || matchedHosts.length === 0) {
      throw new Error(`Host not found: ${alias}`);
    }
    return first(matchedHosts);
  }

  async validateLocalFileOrThrow(localPath) {
    const resolvedPath = toAbsolutePath(localPath);
    if (!resolvedPath) {
      throw new Error('Local file path is required.');
    }
    const exists = await fs.pathExists(resolvedPath);
    if (!exists) {
      throw new Error(`Local file does not exist: ${resolvedPath}`);
    }
    const stat = await fs.stat(resolvedPath);
    if (!stat.isFile()) {
      throw new Error(`Expected a file path (directories are not supported yet): ${resolvedPath}`);
    }
    return { resolvedPath, stat };
  }

  getRemotePath(localFilePath, remotePath) {
    const normalizedRemote = String(remotePath || '').trim();
    if (!normalizedRemote) {
      return path.posix.basename(localFilePath);
    }
    return normalizedRemote;
  }

  async uploadFile(hostAlias, localPath, remotePath) {
    const hostRecord = await this.resolveHostOrThrow(hostAlias);
    const { resolvedPath, stat } = await this.validateLocalFileOrThrow(localPath);
    const destinationPath = this.getRemotePath(resolvedPath, remotePath);

    const sftp = new SftpClient();
    try {
      await sftp.connect({
        host: hostRecord.host,
        username: hostRecord.username,
        privateKey: hostRecord.sshKey,
        password: hostRecord.password || undefined,
      });
      await sftp.fastPut(resolvedPath, destinationPath);
    } finally {
      await sftp.end().catch(() => {});
    }

    return {
      success: true,
      host: hostRecord.name,
      localPath: resolvedPath,
      remotePath: destinationPath,
      fileSize: stat.size,
    };
  }
}

export async function promptSequenceSendFile(hostName, localPath, remotePath) {
  const manager = new HostManager();
  const transfer = new HostTransferManager();

  const resolved = await resolveSingleFilePathArg(hostName, localPath);
  let hostAlias = resolved.hostAlias;
  let resolvedLocalPath = resolved.localPath;
  let resolvedRemotePath = String(remotePath || '').trim();

  if (!hostAlias) {
    const allHosts = await manager.getAllHosts();
    if (allHosts.length === 0) {
      throw new Error('No hosts found. Please add a host first.');
    }
    const selectedHostUuid = await select({
      message: 'Select host to send file to:',
      choices: allHosts.map((host) => ({
        name: formatHostChoiceLabel(host),
        value: host.uuid,
      })),
    });
    const selectedHost = await manager.getHostByUUID(selectedHostUuid);
    if (!selectedHost) {
      throw new Error('Host not found.');
    }
    hostAlias = selectedHost.name;
  }

  if (!resolvedLocalPath) {
    resolvedLocalPath = await input({
      message: 'Local file path:',
      validate: async (value) => {
        const normalized = String(value || '').trim();
        if (!normalized) {
          return 'Local file path is required.';
        }
        try {
          await transfer.validateLocalFileOrThrow(normalized);
          return true;
        } catch (err) {
          return err.message || 'Invalid local file path.';
        }
      },
    });
    resolvedLocalPath = String(resolvedLocalPath).trim();
  } else {
    await transfer.validateLocalFileOrThrow(resolvedLocalPath);
  }

  if (!resolvedRemotePath) {
    const defaultRemote = path.posix.basename(toAbsolutePath(resolvedLocalPath) || resolvedLocalPath);
    const enteredRemote = await input({
      message: 'Remote path (optional, defaults to remote home basename):',
      default: defaultRemote,
    });
    const normalizedRemote = String(enteredRemote || '').trim();
    resolvedRemotePath = normalizedRemote === defaultRemote ? '' : normalizedRemote;
  }

  return transfer.uploadFile(hostAlias, resolvedLocalPath, resolvedRemotePath);
}

export default HostTransferManager;
