import fs from 'fs-extra';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { first, omit, set } from 'lodash-es';
import { select, input, password, confirm, checkbox } from '@inquirer/prompts';
import prettyjson from 'prettyjson';
import LowDB from '../database/jsondb.js';
import { paths, jsonDatabases } from '../common.js';
import { decryptItems, decryptItem } from '../utils/dataManager.js';
import { provisionSshKeyWithPassword } from '../utils/sshKeyProvisioner.js';
import { knackLog } from '../ui/log.js';

fs.ensureDirSync(paths.key_storage); // Ensure the key storage directory exists
fs.ensureDirSync(paths.jsondb); // Ensure the key storage directory exists

// A host needs an SSH key or a password. If only a password is given, log in with it,
// generate a key pair, install the public key on the host, and use the private key.
const resolveSshKeyFromPassword = async (hostDetails) => {
  const password = String(hostDetails.password || '').trim();
  if (!password) {
    throw new Error('Either an SSH key path or a password is required.');
  }
  const { privateKey } = await provisionSshKeyWithPassword({
    host: String(hostDetails.host || '').trim(),
    username: String(hostDetails.username || '').trim(),
    password,
  });
  return privateKey;
};

class HostManager {
  constructor(dbFile = `${paths.jsondb}/${jsonDatabases.HOSTS}`) {
    this.db = new LowDB(dbFile);
  }

  async addHost(hostDetails) {
    const { sshKeyPath } = hostDetails;

    let sshKey = '';
    if (sshKeyPath && fs.existsSync(sshKeyPath)) {
      sshKey = fs.readFileSync(path.resolve(sshKeyPath), 'utf8');
    } else if (sshKeyPath) {
      throw new Error(`SSH key path does not exist: ${sshKeyPath}`);
    }

    if (!sshKey) {
      sshKey = await resolveSshKeyFromPassword(hostDetails);
    }

    set(hostDetails, 'uuid', uuidv4());
    set(hostDetails, 'sshKey', sshKey);
    delete hostDetails.sshKeyPath;
    await this.db.add(hostDetails);

    return hostDetails;
  }

  async getAllHosts() {
    let result = await this.db.getAll();
    result = result.map(item => omit(item, ['sshKey', 'password']));
    return result;
  }

  async getHostByUUID(uuid) {
    const item = await this.db.getBy({ uuid });
    return item ? decryptItem(item, jsonDatabases.HOSTS) : item;
  }

  async updateHost(uuid, updates) {
    if (updates.sshKeyPath) {
      if (fs.existsSync(updates.sshKeyPath)) {
        updates.sshKey = fs.readFileSync(path.resolve(updates.sshKeyPath), 'utf8');
      } else {
        throw new Error(`SSH key path does not exist: ${updates.sshKeyPath}`);
      }
      delete updates.sshKeyPath;
    }

    // Validate the resulting record, not just the patch: the stored key/password may stay.
    const current = await this.getHostByUUID(uuid);
    if (current) {
      const effective = { ...current, ...updates };
      if (!effective.sshKey) {
        effective.sshKey = await resolveSshKeyFromPassword(effective);
        updates.sshKey = effective.sshKey;
      }
    }

    await this.db.update({ uuid }, updates);
    return await this.getHostByUUID(uuid);
  }

  async deleteHost(uuid) {
    return await this.db.delete({ uuid });
  }

  async findByName(name) {
    const items = await this.db.findBy('name', name);
    return decryptItems(items, jsonDatabases.HOSTS);
  }

  hostExists(uuid) {
    return this.db.exists({ uuid });
  }

  clearAllHosts() {
    this.db.clear();
  }

  countHosts() {
    return this.db.count();
  }
}

const isValidPort = (value) => {
  const normalized = String(value || '').trim();
  if (!/^\d+$/.test(normalized)) {
    return false;
  }

  const number = Number(normalized);
  return number >= 1 && number <= 65535;
};

const normalizePortforwardProfile = (profile) => ({
  name: profile.name.trim(),
  remotePort: Number(String(profile.remotePort).trim()),
  localPort: Number(String(profile.localPort || profile.remotePort).trim()),
  targetHost: String(profile.targetHost || 'localhost').trim() || 'localhost'
});

const formatHostChoiceLabel = (host) => `${host.name} (${host.host})`;

const writeHostKeyAndGetPath = (hostRecord) => {
  const filePath = path.join(paths.key_storage, `${hostRecord?.name}-key`);
  fs.writeFileSync(filePath, hostRecord?.sshKey, { mode: 0o600 });
  return filePath;
};

const buildSshPortforwardCommand = (hostRecord, profile) => {
  const filePath = writeHostKeyAndGetPath(hostRecord);
  const normalized = normalizePortforwardProfile(profile);
  return `ssh -N -i ${filePath} -L ${normalized.localPort}:${normalized.targetHost}:${normalized.remotePort} ${hostRecord.username}@${hostRecord.host}`;
};

const findHostByNameOrThrow = async (manager, hostName) => {
  const hosts = await manager.findByName(hostName);
  if (hosts.length === 0) {
    throw new Error(`Host not found: ${hostName}`);
  }
  return first(hosts);
};

const findPortforwardProfileByName = (hostRecord, profileName) => {
  const profiles = hostRecord.portforwards || [];
  return profiles.find(profile => profile.name === profileName);
};

const promptPortforwardProfileInput = async (existingProfiles = [], existingProfile = null) => {
  const profileName = await input({
    message: 'Portforward name:',
    default: existingProfile?.name || '',
    validate: (value) => {
      const normalized = value.trim();
      if (!normalized) {
        return 'Portforward name is required.';
      }

      const duplicate = existingProfiles.find(profile => profile.name === normalized);
      if (duplicate && duplicate.name !== existingProfile?.name) {
        return 'A portforward profile with this name already exists.';
      }
      return true;
    }
  });

  const remotePort = await input({
    message: 'Remote port:',
    default: existingProfile?.remotePort ? String(existingProfile.remotePort) : '',
    validate: (value) => isValidPort(value) || 'Enter a valid port between 1 and 65535.'
  });

  const localPort = await input({
    message: 'Local port (optional, defaults to remote port):',
    default: existingProfile?.localPort ? String(existingProfile.localPort) : '',
    validate: (value) => {
      if (!value.trim()) {
        return true;
      }
      return isValidPort(value) || 'Enter a valid port between 1 and 65535.';
    }
  });

  const targetHost = await input({
    message: 'Target host (optional, defaults to localhost):',
    default: existingProfile?.targetHost || 'localhost'
  });

  return normalizePortforwardProfile({
    name: profileName,
    remotePort,
    localPort,
    targetHost
  });
};

const promptManagePortforwards = async (initialProfiles = []) => {
  let profiles = [...(initialProfiles || [])];

  while (true) {
    const action = await select({
      message: 'Portforward profiles',
      choices: [
        { name: 'Add profile', value: 'add' },
        { name: 'Edit profile', value: 'edit', disabled: profiles.length === 0 },
        { name: 'Delete profile', value: 'delete', disabled: profiles.length === 0 },
        { name: 'Done', value: 'done' }
      ]
    });

    if (action === 'done') {
      return profiles.map(normalizePortforwardProfile);
    }

    if (action === 'add') {
      const created = await promptPortforwardProfileInput(profiles);
      profiles.push(created);
      continue;
    }

    if (action === 'edit') {
      const selectedProfileName = await select({
        message: 'Select profile to edit:',
        choices: profiles.map(profile => ({
          name: `${profile.name}: ${profile.localPort}:${profile.targetHost}:${profile.remotePort}`,
          value: profile.name
        }))
      });
      const current = profiles.find(profile => profile.name === selectedProfileName);
      const updated = await promptPortforwardProfileInput(profiles, current);
      profiles = profiles.map(profile => (profile.name === selectedProfileName ? updated : profile));
      continue;
    }

    if (action === 'delete') {
      const selectedProfileNames = await checkbox({
        message: 'Select profile(s) to delete:',
        choices: profiles.map(profile => ({
          name: `${profile.name}: ${profile.localPort}:${profile.targetHost}:${profile.remotePort}`,
          value: profile.name
        })),
        validate: (value) => {
          if (!value || value.length === 0) {
            return 'Please select at least one profile.';
          }
          return true;
        }
      });
      profiles = profiles.filter(profile => !selectedProfileNames.includes(profile.name));
    }
  }
};

export async function getConnectionDetails(name, format = 'json', options = {}) {
  const manager = new HostManager();
  let result = await manager.findByName(name);
  if (result.length === 0) return '';
  result = first(result);
  if (format === 'command-ssh') {
    const filePath = writeHostKeyAndGetPath(result);
    return `ssh -o ServerAliveInterval=30 -o ServerAliveCountMax=3 -i ${filePath} ${result.username}@${result.host}`;
  }
  if (format === 'command-portforward') {
    const profileName = options.profileName;
    if (!profileName) {
      throw new Error('Portforward profile name is required.');
    }
    const profile = findPortforwardProfileByName(result, profileName);
    if (!profile) {
      throw new Error(`Portforward profile not found: ${profileName}`);
    }
    return buildSshPortforwardCommand(result, profile);
  }
  return result;
}

export async function promptSequenceAddHost() {
  const manager = new HostManager();

  try {
    const host = await input({
      message: 'Host:',
      validate: (value) => {
        if (!value.trim()) {
          return 'Host cannot be empty.';
        }
        return true;
      }
    });
    const username = await input({
      message: 'Username:',
      default: 'ubuntu',
      validate: (value) => {
        if (!value.trim()) {
          return 'Username cannot be empty.';
        }
        return true;
      }
    });
    const sshKeyPath = await input({
      message: 'SSH Key Path (leave empty to generate one using the password):',
      validate: (value) => {
        const normalized = value.trim();
        if (normalized && !fs.existsSync(normalized)) {
          return `SSH key path does not exist: ${normalized}`;
        }
        return true;
      }
    });
    const hasSshKeyPath = Boolean(sshKeyPath.trim());
    const passwordValue = await password({
      message: hasSshKeyPath
        ? 'Password (optional):'
        : 'Password (required when no SSH key path is given):',
      validate: (value) => {
        if (!hasSshKeyPath && !value.trim()) {
          return 'Enter an SSH key path or a password.';
        }
        return true;
      }
    });
    const name = await input({
      message: 'Name (Alias):',
      validate: (value) => {
        if (!value.trim()) {
          return 'Name cannot be empty.';
        }
        return true;
      }
    });

    const shouldConfigurePortforwards = await confirm({
      message: 'Do you want to configure portforward profiles now?',
      default: false
    });
    const portforwards = shouldConfigurePortforwards
      ? await promptManagePortforwards([])
      : [];

    const hostObject = {
      host: host.trim(),
      username: username.trim(),
      sshKeyPath: sshKeyPath.trim(),
      password: (passwordValue || '').trim(),
      name: name.trim(),
      portforwards
    };

    // Add host to manager
    await manager.addHost(hostObject);

    knackLog.ok('Host added successfully.');
  } catch (error) {
    knackLog.err('Error adding host', error.message);
  }
}

export async function promptSequenceEditHost() {
  const manager = new HostManager();

  try {
    // Get all hosts
    const allHosts = await manager.getAllHosts();

    if (allHosts.length === 0) {
      knackLog.info('No hosts found. Please add a host first.');
      return;
    }

    // Select host to edit
    const selectedHost = await select({
      message: 'Select a host to edit:',
      choices: allHosts.map(host => ({
        name: `${host.name} (${host.host})`,
        value: host.uuid
      }))
    });

    // Get the full host details (including sshKey)
    const currentHost = await manager.getHostByUUID(selectedHost);

    if (!currentHost) {
      knackLog.warn('Host not found.');
      return;
    }

    // Prompt for edits with current values as defaults
    const name = await input({
      message: 'Name (Alias):',
      default: currentHost.name,
      validate: (input) => {
        if (!input || !input.trim()) {
          return 'Name cannot be empty.';
        }
        return true;
      }
    });

    const host = await input({
      message: 'Host:',
      default: currentHost.host,
      validate: (input) => {
        if (!input || !input.trim()) {
          return 'Host cannot be empty.';
        }
        return true;
      }
    });

    const username = await input({
      message: 'Username:',
      default: currentHost.username || 'ubuntu'
    });

    const sshKeyPath = await input({
      message: 'SSH Key Path (leave empty to keep current):',
      default: '',
      validate: (input) => {
        if (input && input.trim() && !fs.existsSync(input.trim())) {
          return `SSH key path does not exist: ${input}`;
        }
        return true;
      }
    });

    const passwordAnswer = await password({
      message: 'Password (press Enter to keep current, type "CLEAR" to remove):',
      required: false
    });
    const portforwards = await promptManagePortforwards(currentHost.portforwards || []);

    const answers = {
      name,
      host,
      username,
      sshKeyPath,
      password: passwordAnswer,
      portforwards
    };

    // Prepare update object
    const updates = {
      name: answers.name.trim(),
      host: answers.host.trim(),
      username: answers.username.trim() || 'ubuntu'
    };

    // Handle SSH key path
    if (answers.sshKeyPath && answers.sshKeyPath.trim()) {
      updates.sshKeyPath = answers.sshKeyPath.trim();
    }

    // Handle password
    if (answers.password === 'CLEAR') {
      updates.password = '';
    } else if (answers.password && answers.password.trim()) {
      updates.password = answers.password.trim();
    }

    updates.portforwards = answers.portforwards;

    // Update the host
    const updatedHost = await manager.updateHost(selectedHost, updates);
    knackLog.ok('Host updated successfully.');
    console.log(prettyjson.render(omit(updatedHost, ['sshKey', 'password'])));
  } catch (error) {
    knackLog.err('Error editing host', error.message);
  }
}

export async function promptSequenceDeleteHost() {
  const manager = new HostManager();

  try {
    const allHosts = await manager.getAllHosts();

    if (allHosts.length === 0) {
      knackLog.info('No hosts found. Please add a host first.');
      return;
    }

    const selectedHosts = await checkbox({
      message: 'Select host(s) to delete:',
      choices: allHosts.map(host => ({
        name: `${host.name} (${host.host})`,
        value: host.uuid
      })),
      validate: (value) => {
        if (!value || value.length === 0) {
          return 'Please select at least one host.';
        }
        return true;
      }
    });

    const resolvedHostsMap = new Map();
    for (const selected of selectedHosts) {
      let matchedHost;
      if (typeof selected === 'string') {
        matchedHost = allHosts.find(host =>
          host.uuid === selected
          || host.name === selected
          || `${host.name} (${host.host})` === selected
        );
      } else if (selected && typeof selected === 'object') {
        const candidate = selected.uuid || selected.value || selected.name;
        matchedHost = allHosts.find(host =>
          host.uuid === candidate
          || host.name === candidate
          || `${host.name} (${host.host})` === candidate
        );
      }

      if (matchedHost) {
        resolvedHostsMap.set(matchedHost.uuid, matchedHost);
      }
    }

    const hostsToDelete = [...resolvedHostsMap.values()];
    if (hostsToDelete.length === 0) {
      knackLog.warn('No valid hosts selected for deletion.');
      return;
    }

    const hostNames = hostsToDelete.map(host => host.name).join(', ');
    const isConfirmed = await confirm({
      message: `Are you sure you want to delete ${hostsToDelete.length} host(s): ${hostNames}?`,
      default: false
    });

    if (!isConfirmed) {
      knackLog.info('Delete cancelled.');
      return;
    }

    let deletedCount = 0;
    const failed = [];
    for (const host of hostsToDelete) {
      const existsBeforeDelete = await manager.hostExists(host.uuid);
      if (!existsBeforeDelete) {
        failed.push(host.name);
        continue;
      }

      await manager.deleteHost(host.uuid);
      const existsAfterDelete = await manager.hostExists(host.uuid);
      if (!existsAfterDelete) {
        deletedCount += 1;
      } else {
        failed.push(host.name);
      }
    }

    console.log(prettyjson.render({
      requested: hostsToDelete.length,
      deleted: deletedCount,
      failed: failed.length ? failed : undefined
    }));
  } catch (error) {
    knackLog.err('Error deleting host', error.message);
  }
}

export async function getPortforwardCommand(hostName, profileName) {
  const manager = new HostManager();
  const selectedHost = await findHostByNameOrThrow(manager, hostName);
  const selectedProfile = findPortforwardProfileByName(selectedHost, profileName);
  if (!selectedProfile) {
    throw new Error(`Portforward profile not found on host "${hostName}": ${profileName}`);
  }
  return buildSshPortforwardCommand(selectedHost, selectedProfile);
}

export async function promptSequenceGetLoginCommand(hostName) {
  const manager = new HostManager();
  const promptContext = { output: process.stderr };

  let resolvedName = hostName?.trim() || '';
  if (!resolvedName) {
    const allHosts = await manager.getAllHosts();
    if (allHosts.length === 0) {
      throw new Error('No hosts found. Please add a host first.');
    }
    const selectedHostUuid = await select({
      message: 'Select host:',
      choices: allHosts.map(host => ({
        name: formatHostChoiceLabel(host),
        value: host.uuid
      }))
    }, promptContext);
    const selectedHost = await manager.getHostByUUID(selectedHostUuid);
    if (!selectedHost) {
      throw new Error('Host not found.');
    }
    resolvedName = selectedHost.name;
  }

  const command = await getConnectionDetails(resolvedName, 'command-ssh');
  if (!command) {
    throw new Error(`Host not found: ${resolvedName}`);
  }
  return command;
}

export async function promptSequenceGetPortforwardCommand(hostName, profileName) {
  const manager = new HostManager();
  let selectedHost;

  // Route inquirer UI to stderr so the surrounding shell can capture the final
  // ssh command from stdout via $(...) while prompts still render on the TTY.
  const promptContext = { output: process.stderr };

  if (hostName) {
    selectedHost = await findHostByNameOrThrow(manager, hostName);
  } else {
    const allHosts = await manager.getAllHosts();
    if (allHosts.length === 0) {
      throw new Error('No hosts found. Please add a host first.');
    }
    const selectedHostUuid = await select({
      message: 'Select host:',
      choices: allHosts.map(host => ({
        name: formatHostChoiceLabel(host),
        value: host.uuid
      }))
    }, promptContext);
    selectedHost = await manager.getHostByUUID(selectedHostUuid);
  }

  const hostPortforwards = selectedHost.portforwards || [];
  if (hostPortforwards.length === 0) {
    throw new Error(`No portforward profiles configured for host "${selectedHost.name}".`);
  }

  let selectedProfile;
  if (profileName) {
    selectedProfile = findPortforwardProfileByName(selectedHost, profileName);
    if (!selectedProfile) {
      throw new Error(`Portforward profile not found on host "${selectedHost.name}": ${profileName}`);
    }
  } else {
    const selectedProfileName = await select({
      message: `Select portforward profile for ${selectedHost.name}:`,
      choices: hostPortforwards.map(profile => ({
        name: `${profile.name}: ${profile.localPort || profile.remotePort}:${profile.targetHost || 'localhost'}:${profile.remotePort}`,
        value: profile.name
      }))
    }, promptContext);
    selectedProfile = findPortforwardProfileByName(selectedHost, selectedProfileName);
  }

  return buildSshPortforwardCommand(selectedHost, selectedProfile);
}

export { HostManager };
