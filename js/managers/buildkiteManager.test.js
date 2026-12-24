import { describe, it, expect } from 'vitest';
import {
    detectPlatform,
    updateAgentConfig,
    getInstallCommands,
    getServiceCommand,
    resolveToken,
} from './buildkiteManager.js';

describe('buildkiteManager', () => {
    describe('detectPlatform', () => {
        it('detects debian/ubuntu linux', () => {
            const res = detectPlatform({
                platform: 'linux',
                existsSync: (p) => p === '/etc/debian_version',
            });
            expect(res).toEqual({
                os: 'linux',
                family: 'debian',
                cfgPath: '/etc/buildkite-agent/buildkite-agent.cfg',
            });
        });

        it('detects redhat/fedora linux', () => {
            const res = detectPlatform({
                platform: 'linux',
                existsSync: (p) => p === '/etc/redhat-release',
            });
            expect(res).toEqual({
                os: 'linux',
                family: 'redhat',
                cfgPath: '/etc/buildkite-agent/buildkite-agent.cfg',
            });
        });

        it('detects macOS with brew prefix', () => {
            const res = detectPlatform({
                platform: 'darwin',
                execSync: () => '/usr/local\n',
            });
            expect(res).toEqual({
                os: 'darwin',
                family: 'homebrew',
                cfgPath: '/usr/local/etc/buildkite-agent/buildkite-agent.cfg',
            });
        });

        it('throws on unsupported OS', () => {
            expect(() => detectPlatform({ platform: 'win32' })).toThrow(/Unsupported operating system/);
        });
    });

    describe('updateAgentConfig', () => {
        it('replaces existing token and uncommented/commented keys', () => {
            const initial = [
                '# Buildkite Agent Configuration',
                'token="old-token"',
                '# tags="queue=default"',
                'build-path="/var/lib/buildkite-agent/builds"',
                '',
            ].join('\n');

            const updated = updateAgentConfig(initial, {
                token: 'new-token-123',
                tags: 'queue=linux,gpu=true',
                name: 'worker-01',
            });

            expect(updated).toContain('token="new-token-123"');
            expect(updated).not.toContain('old-token');
            expect(updated).toContain('tags="queue=linux,gpu=true"');
            expect(updated).toContain('build-path="/var/lib/buildkite-agent/builds"');
            expect(updated).toContain('name="worker-01"');
        });

        it('skips undefined or empty values', () => {
            const initial = 'token="keep"\n';
            const updated = updateAgentConfig(initial, { token: undefined, tags: '' });
            expect(updated).toBe('token="keep"\n');
        });
    });

    describe('getInstallCommands', () => {
        it('returns apt commands for debian', () => {
            const cmds = getInstallCommands('debian');
            expect(cmds.some((c) => c.includes('apt-get install -y buildkite-agent'))).toBe(true);
        });

        it('returns yum commands for redhat', () => {
            const cmds = getInstallCommands('redhat');
            expect(cmds.some((c) => c.includes('yum -y install buildkite-agent'))).toBe(true);
        });

        it('returns brew commands for homebrew', () => {
            const cmds = getInstallCommands('homebrew');
            expect(cmds).toEqual([
                'brew tap buildkite/buildkite',
                'brew install buildkite-agent',
            ]);
        });
    });

    describe('getServiceCommand', () => {
        it('returns systemctl commands on linux', () => {
            expect(getServiceCommand('linux', 'enable')).toBe('sudo systemctl enable --now buildkite-agent');
            expect(getServiceCommand('linux', 'status')).toBe('sudo systemctl status buildkite-agent --no-pager');
        });

        it('returns brew services commands on darwin', () => {
            expect(getServiceCommand('darwin', 'enable')).toBe('brew services start buildkite-agent');
            expect(getServiceCommand('darwin', 'restart')).toBe('brew services restart buildkite-agent');
        });
    });

    describe('resolveToken', () => {
        it('returns explicit token option', async () => {
            await expect(resolveToken({ token: '  bk-123  ' })).resolves.toBe('bk-123');
        });
    });
});
