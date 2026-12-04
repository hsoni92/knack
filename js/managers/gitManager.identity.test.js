import { describe, expect, it } from 'vitest';
import { identityFromGitCredential } from './gitManager.js';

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