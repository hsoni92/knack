import fs from 'fs-extra';
import path from 'path';
import { paths } from '../common.js';

/**
 * OAuth app credentials for GitHub device flow.
 * Priority: env vars, then `install/github-oauth.json` (gitignored when it contains a secret).
 */
export async function loadOAuthConfig() {
  const clientId = process.env.KNACK_OAUTH_CLIENT_ID?.trim();
  const clientSecret = process.env.KNACK_OAUTH_CLIENT_SECRET?.trim();

  if (clientId && clientSecret) {
    return { clientId, clientSecret };
  }

  const configPath = path.join(paths.base, 'install', 'github-oauth.json');
  if (await fs.pathExists(configPath)) {
    const raw = await fs.readJson(configPath);
    const id = String(raw?.clientId ?? raw?.client_id ?? '').trim();
    const secret = String(raw?.clientSecret ?? raw?.client_secret ?? '').trim();
    if (id && secret) {
      return { clientId: id, clientSecret: secret };
    }
  }

  throw new Error(
    'GitHub OAuth credentials missing. Set KNACK_OAUTH_CLIENT_ID and KNACK_OAUTH_CLIENT_SECRET, ' +
      'or create install/github-oauth.json (see install/github-oauth.sample.json).'
  );
}