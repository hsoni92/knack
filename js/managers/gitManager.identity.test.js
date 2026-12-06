import { afterEach, describe, expect, it } from 'vitest';
import fs from 'fs-extra';
import path from 'path';
import os from 'os';
import simpleGit from 'simple-git';
import { applyOriginRemoteCredential, identityFromGitCredential } from './gitManager.js';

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