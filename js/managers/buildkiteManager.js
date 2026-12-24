import fs from 'fs';
import os from 'os';
import { execSync } from 'child_process';
import { password as promptPassword } from '@inquirer/prompts';
import ora from 'ora';
import chalk from 'chalk';

const LINUX_CFG_PATH = '/etc/buildkite-agent/buildkite-agent.cfg';

/**
 * Detect the current OS platform and Linux package manager family.
 * @param {object} [deps]
 * @param {string} [deps.platform]
 * @param {(path: string) => boolean} [deps.existsSync]
 * @param {(cmd: string) => string} [deps.execSync]
 * @returns {{ os: 'linux' | 'darwin', family: 'debian' | 'redhat' | 'homebrew', cfgPath: string }}
 */
export function detectPlatform(deps = {}) {
    const platform = deps.platform ?? os.platform();
    const exists = deps.existsSync ?? fs.existsSync;
    const run = deps.execSync ?? ((cmd) => execSync(cmd, { encoding: 'utf8' }));

    if (platform === 'darwin') {
        let prefix = '/opt/homebrew';
        try {
            prefix = run('brew --prefix').trim() || prefix;
        } catch {
            // fallback to /opt/homebrew
        }
        return {
            os: 'darwin',
            family: 'homebrew',
            cfgPath: `${prefix}/etc/buildkite-agent/buildkite-agent.cfg`,
        };
    }

    if (platform === 'linux') {
        if (exists('/etc/debian_version')) {
            return { os: 'linux', family: 'debian', cfgPath: LINUX_CFG_PATH };
        }
        if (exists('/etc/redhat-release') || exists('/etc/fedora-release')) {
            return { os: 'linux', family: 'redhat', cfgPath: LINUX_CFG_PATH };
        }
        throw new Error('Unsupported Linux distribution. Expected Debian/Ubuntu or RHEL/Fedora/CentOS.');
    }

    throw new Error(`Unsupported operating system: ${platform}. Only Linux and macOS are supported.`);
}

/**
 * Update or insert key="value" settings in buildkite-agent.cfg content.
 * Preserves existing comments and unrelated settings.
 * @param {string} content
 * @param {Record<string, string | undefined>} updates
 * @returns {string}
 */
export function updateAgentConfig(content, updates) {
    let result = content;
    for (const [key, value] of Object.entries(updates)) {
        if (value === undefined || value === null || value === '') continue;
        const escaped = String(value).replace(/"/g, '\\"');
        const line = `${key}="${escaped}"`;
        const regex = new RegExp(`^#?\\s*${key}\\s*=.*$`, 'm');
        if (regex.test(result)) {
            result = result.replace(regex, line);
        } else {
            const sep = result.length > 0 && !result.endsWith('\n') ? '\n' : '';
            result += `${sep}${line}\n`;
        }
    }
    return result;
}

/**
 * Build shell commands to install buildkite-agent for the detected platform family.
 * @param {'debian' | 'redhat' | 'homebrew'} family
 * @returns {string[]}
 */
export function getInstallCommands(family) {
    if (family === 'debian') {
        return [
            'curl -fsSL https://keys.openpgp.org/vks/v1/by-fingerprint/32A37959C2FA5C3C99EFBC32A79206696452D198 | sudo gpg --dearmor --yes -o /usr/share/keyrings/buildkite-agent-archive-keyring.gpg',
            'echo "deb [signed-by=/usr/share/keyrings/buildkite-agent-archive-keyring.gpg] https://apt.buildkite.com/buildkite-agent stable main" | sudo tee /etc/apt/sources.list.d/buildkite-agent.list > /dev/null',
            'sudo apt-get update -qq && sudo apt-get install -y buildkite-agent',
        ];
    }
    if (family === 'redhat') {
        return [
            'sudo sh -c \'echo "[buildkite-agent]\nname = Buildkite Pty Ltd\nbaseurl = https://yum.buildkite.com/buildkite-agent/stable/x86_64/\nenabled=1\ngpgcheck=0\npriority=1" > /etc/yum.repos.d/buildkite-agent.repo\'',
            'sudo yum -y install buildkite-agent',
        ];
    }
    if (family === 'homebrew') {
        return [
            'brew tap buildkite/buildkite',
            'brew install buildkite-agent',
        ];
    }
    throw new Error(`Unsupported package family: ${family}`);
}

/**
 * Build the service control command for the detected platform.
 * @param {'linux' | 'darwin'} platformOs
 * @param {'start' | 'stop' | 'restart' | 'status' | 'enable'} action
 * @returns {string}
 */
export function getServiceCommand(platformOs, action) {
    if (platformOs === 'darwin') {
        if (action === 'enable' || action === 'start') return 'brew services start buildkite-agent';
        if (action === 'stop') return 'brew services stop buildkite-agent';
        if (action === 'restart') return 'brew services restart buildkite-agent';
        if (action === 'status') return 'brew services info buildkite-agent';
    } else {
        if (action === 'enable') return 'sudo systemctl enable --now buildkite-agent';
        if (action === 'start') return 'sudo systemctl start buildkite-agent';
        if (action === 'stop') return 'sudo systemctl stop buildkite-agent';
        if (action === 'restart') return 'sudo systemctl restart buildkite-agent';
        if (action === 'status') return 'sudo systemctl status buildkite-agent --no-pager';
    }
    throw new Error(`Unsupported service action: ${action}`);
}

/**
 * Resolve the Buildkite agent token from options, env, or interactive prompt.
 * @param {object} [opts]
 * @param {string} [opts.token]
 * @returns {Promise<string>}
 */
export async function resolveToken(opts = {}) {
    const candidate = opts.token || process.env.BUILDKITE_AGENT_TOKEN;
    if (candidate && candidate.trim()) {
        return candidate.trim();
    }
    const entered = await promptPassword({
        message: 'Enter your Buildkite Agent token:',
        mask: '*',
        validate: (v) => (v && v.trim().length > 0 ? true : 'Token cannot be empty'),
    });
    return entered.trim();
}

function runShell(cmd, opts = {}) {
    return execSync(cmd, { stdio: opts.stdio ?? 'inherit', encoding: 'utf8' });
}

function isAgentInstalled() {
    try {
        execSync('command -v buildkite-agent', { stdio: 'ignore' });
        return true;
    } catch {
        return false;
    }
}

function writeConfigFile(cfgPath, content, platformOs) {
    if (platformOs === 'darwin') {
        fs.writeFileSync(cfgPath, content, 'utf8');
        return;
    }
    execSync(`sudo tee "${cfgPath}" > /dev/null`, {
        input: content,
        stdio: ['pipe', 'ignore', 'inherit'],
    });
}

function readConfigFile(cfgPath) {
    try {
        return fs.readFileSync(cfgPath, 'utf8');
    } catch {
        return execSync(`sudo cat "${cfgPath}"`, { encoding: 'utf8' });
    }
}

export class BuildkiteManager {
    /**
     * Install, configure, and start the Buildkite agent.
     * @param {object} [opts]
     * @param {string} [opts.token]
     * @param {string} [opts.tags]
     * @param {string} [opts.name]
     */
    async setup(opts = {}) {
        const platform = detectPlatform();
        const token = await resolveToken(opts);

        if (!isAgentInstalled()) {
            const spinner = ora(`Installing buildkite-agent (${platform.family})...`).start();
            try {
                for (const cmd of getInstallCommands(platform.family)) {
                    runShell(cmd, { stdio: 'pipe' });
                }
                spinner.succeed('Installed buildkite-agent');
            } catch (err) {
                spinner.fail('Failed to install buildkite-agent');
                throw err;
            }
        } else {
            console.log(chalk.green('✔ buildkite-agent is already installed'));
        }

        const configSpinner = ora(`Configuring ${platform.cfgPath}...`).start();
        try {
            const existing = readConfigFile(platform.cfgPath);
            const updated = updateAgentConfig(existing, {
                token,
                tags: opts.tags,
                name: opts.name,
            });
            writeConfigFile(platform.cfgPath, updated, platform.os);
            configSpinner.succeed('Updated buildkite-agent.cfg');
        } catch (err) {
            configSpinner.fail('Failed to update buildkite-agent.cfg');
            throw err;
        }

        const svcSpinner = ora('Enabling and starting buildkite-agent service...').start();
        try {
            runShell(getServiceCommand(platform.os, 'enable'), { stdio: 'pipe' });
            if (platform.os === 'linux') {
                runShell(getServiceCommand(platform.os, 'restart'), { stdio: 'pipe' });
            }
            svcSpinner.succeed('buildkite-agent is running');
        } catch (err) {
            svcSpinner.fail('Failed to start buildkite-agent service');
            throw err;
        }
    }

    /**
     * Show buildkite-agent service status.
     */
    async status() {
        const platform = detectPlatform();
        runShell(getServiceCommand(platform.os, 'status'));
    }

    /**
     * Start, stop, or restart the buildkite-agent service.
     * @param {'start' | 'stop' | 'restart'} action
     */
    async service(action) {
        const platform = detectPlatform();
        const spinner = ora(`Running ${action} on buildkite-agent...`).start();
        try {
            runShell(getServiceCommand(platform.os, action), { stdio: 'pipe' });
            spinner.succeed(`buildkite-agent ${action} succeeded`);
        } catch (err) {
            spinner.fail(`buildkite-agent ${action} failed`);
            throw err;
        }
    }

    /**
     * Stop and uninstall buildkite-agent.
     */
    async uninstall() {
        const platform = detectPlatform();
        const spinner = ora('Stopping and removing buildkite-agent...').start();
        try {
            try {
                runShell(getServiceCommand(platform.os, 'stop'), { stdio: 'pipe' });
            } catch {
                // ignore if already stopped
            }
            if (platform.family === 'debian') {
                runShell('sudo apt-get remove -y buildkite-agent', { stdio: 'pipe' });
            } else if (platform.family === 'redhat') {
                runShell('sudo yum remove -y buildkite-agent', { stdio: 'pipe' });
            } else if (platform.family === 'homebrew') {
                runShell('brew uninstall buildkite-agent', { stdio: 'pipe' });
            }
            spinner.succeed('Uninstalled buildkite-agent');
        } catch (err) {
            spinner.fail('Failed to uninstall buildkite-agent');
            throw err;
        }
    }
}
