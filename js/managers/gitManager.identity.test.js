import { afterEach, describe, expect, it } from 'vitest';
import fs from 'fs-extra';
import path from 'path';
import os from 'os';
import simpleGit from 'simple-git';
import { applyOriginRemoteCredential, composeRepoUrl, detectProviderFromToken, identityFromGitCredential } from './gitManager.js';

describe('identityFromGitCredential', () => {
  it('maps credential username to local git author', () => {
    expect(identityFromGitCredential({ username: 'work-bot' })).toEqual({
      name: 'work-bot',
      email: 'work-bot@users.noreply.github.com',
    });
  });

  it('returns null when username is missing', () => {
    expect(identityFromGitCredential({})).toBeNull();
  });
});

describe('applyOriginRemoteCredential', () => {
  let repoDir;

  afterEach(async () => {
    if (repoDir) await fs.remove(repoDir);
    repoDir = undefined;
  });

  it('embeds credential into an HTTPS origin without validation', async () => {
    repoDir = await fs.mkdtemp(path.join(os.tmpdir(), 'knack-origin-'));
    const git = simpleGit(repoDir);
    await git.init();
    await git.addRemote('origin', 'https://github.com/org/demo.git');

    await applyOriginRemoteCredential(
      repoDir,
      { username: 'work-bot', token: 'secret-pat' },
      { validate: false }
    );

    const remotes = await git.getRemotes(true);
    expect(remotes[0].refs.fetch).toBe('https://work-bot:secret-pat@github.com/org/demo.git');
  });

  it('no-ops when origin already embeds the same credential', async () => {
    repoDir = await fs.mkdtemp(path.join(os.tmpdir(), 'knack-origin-'));
    const git = simpleGit(repoDir);
    await git.init();
    const url = 'https://work-bot:secret-pat@github.com/org/demo.git';
    await git.addRemote('origin', url);

    await applyOriginRemoteCredential(
      repoDir,
      { username: 'work-bot', token: 'secret-pat' },
      { validate: false }
    );

    const remotes = await git.getRemotes(true);
    expect(remotes[0].refs.fetch).toBe(url);
  });
});

describe('composeRepoUrl', () => {
  it('composes GitHub URL from repo name and credential username', () => {
    expect(composeRepoUrl('knack', 'hsoni92')).toBe('https://github.com/hsoni92/knack.git');
    expect(composeRepoUrl('knack.git', 'hsoni92')).toBe('https://github.com/hsoni92/knack.git');
  });

  it('composes GitHub URL from owner/repo without overriding owner', () => {
    expect(composeRepoUrl('org/knack', 'hsoni92')).toBe('https://github.com/org/knack.git');
  });

  it('preserves full HTTPS and SSH URLs', () => {
    expect(composeRepoUrl('https://gitlab.com/org/repo.git', 'hsoni92')).toBe('https://gitlab.com/org/repo.git');
    expect(composeRepoUrl('git@github.com:org/repo.git', 'hsoni92')).toBe('git@github.com:org/repo.git');
  });

  it('composes URLs for gitlab and bitbucket providers', () => {
    expect(composeRepoUrl('knack', 'hsoni92', 'gitlab')).toBe('https://gitlab.com/hsoni92/knack.git');
    expect(composeRepoUrl('knack', 'hsoni1321992', 'bitbucket')).toBe('https://bitbucket.org/hsoni1321992/knack.git');
  });
});

describe('detectProviderFromToken', () => {
  it('detects github, gitlab, and bitbucket token prefixes', () => {
    expect(detectProviderFromToken('ghp_abc123')).toBe('github');
    expect(detectProviderFromToken('github_pat_abc123')).toBe('github');
    expect(detectProviderFromToken('glpat-abc123')).toBe('gitlab');
    expect(detectProviderFromToken('ATBBabc123')).toBe('bitbucket');
    expect(detectProviderFromToken('ATCTT3xFfGF0abc')).toBe('bitbucket');
    expect(detectProviderFromToken('unknown-token')).toBeNull();
  });
});