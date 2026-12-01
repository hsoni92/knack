import got from 'got';

const DEVICE_CODE_URL = 'https://github.com/login/device/code';
const ACCESS_TOKEN_URL = 'https://github.com/login/oauth/access_token';

/**
 * @param {{ clientId: string, clientSecret: string, scopes: string[] }} config
 * @param {(info: { verificationUri: string, userCode: string }) => void} onPrompt
 */
export async function authorizeWithDeviceFlow(config, onPrompt) {
  const scope = config.scopes.join(' ');
  const codeRes = await got(DEVICE_CODE_URL, {
    method: 'POST',
    json: {
      client_id: config.clientId,
      scope,
    },
    headers: {
      Accept: 'application/json',
    },
    responseType: 'json',
  }).json();

  onPrompt({
    verificationUri: codeRes.verification_uri,
    userCode: codeRes.user_code,
  });

  const intervalMs = Math.max(5, Number(codeRes.interval) || 5) * 1000;
  const expiresAt = Date.now() + (Number(codeRes.expires_in) || 900) * 1000;

  while (Date.now() < expiresAt) {
    await new Promise((r) => setTimeout(r, intervalMs));

    const tokenRes = await got(ACCESS_TOKEN_URL, {
      method: 'POST',
      json: {
        client_id: config.clientId,
        client_secret: config.clientSecret,
        device_code: codeRes.device_code,
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      },
      headers: {
        Accept: 'application/json',
      },
      responseType: 'json',
      throwHttpErrors: false,
    }).json();

    if (tokenRes.error) {
      if (tokenRes.error === 'authorization_pending' || tokenRes.error === 'slow_down') {
        continue;
      }
      if (tokenRes.error === 'expired_token') {
        throw new Error('GitHub device authorization expired. Run knack onboard again.');
      }
      if (tokenRes.error === 'access_denied') {
        throw new Error('GitHub authorization was denied.');
      }
      throw new Error(
        `GitHub device flow failed: ${tokenRes.error_description || tokenRes.error}`
      );
    }

    if (tokenRes.access_token) {
      return {
        accessToken: tokenRes.access_token,
        tokenType: tokenRes.token_type || 'bearer',
        scope: tokenRes.scope,
      };
    }
  }

  throw new Error('Timed out waiting for GitHub authorization.');
}