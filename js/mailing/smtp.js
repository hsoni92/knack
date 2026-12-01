import nodemailer from 'nodemailer';
import { decrypt } from '../utils/encryption.js';
import { credential } from '../managers/credentialManager.js';

const EMAIL_CREDENTIAL_NAME = 'email';

/** SMTP hosts keyed by provider name or email domain. */
const SMTP_SERVERS = {
  gmail: { host: 'smtp.gmail.com', port: 465, secure: true },
  outlook: { host: 'smtp-mail.outlook.com', port: 587, secure: false },
  yahoo: { host: 'smtp.mail.yahoo.com', port: 465, secure: true },
  zoho: { host: 'smtp.zoho.com', port: 465, secure: true },
  icloud: { host: 'smtp.mail.me.com', port: 587, secure: false },
  gmx: { host: 'mail.gmx.com', port: 587, secure: false },
  yandex: { host: 'smtp.yandex.com', port: 465, secure: true },
  aol: { host: 'smtp.aol.com', port: 465, secure: true },
  protonmail: { host: 'smtp.protonmail.ch', port: 587, secure: false },
  'gmail.com': { host: 'smtp.gmail.com', port: 465, secure: true },
  'outlook.com': { host: 'smtp-mail.outlook.com', port: 587, secure: false },
  'yahoo.com': { host: 'smtp.mail.yahoo.com', port: 465, secure: true },
  'zoho.com': { host: 'smtp.zoho.com', port: 465, secure: true },
  'icloud.com': { host: 'smtp.mail.me.com', port: 587, secure: false },
  'me.com': { host: 'smtp.mail.me.com', port: 587, secure: false },
  'gmx.com': { host: 'mail.gmx.com', port: 587, secure: false },
  'yandex.com': { host: 'smtp.yandex.com', port: 465, secure: true },
  'aol.com': { host: 'smtp.aol.com', port: 465, secure: true },
};

const RATE_LIMIT_CODES = new Set([421, 450, 452, 550, 552]);
const RATE_LIMIT_PATTERNS = [
  /rate limit/i,
  /too many/i,
  /quota/i,
  /daily sending/i,
  /temporarily unavailable/i,
];

export async function getEmailCredential() {
  const cred = await credential.getByName(EMAIL_CREDENTIAL_NAME);
  if (!cred) {
    throw new Error(`Credential "${EMAIL_CREDENTIAL_NAME}" not found in credentials.json`);
  }
  return cred;
}

/** Owner inbox from `email.owner` in credentials.json. */
export async function getEmailOwner() {
  const cred = await getEmailCredential();
  const owner = cred.owner?.trim();
  if (!owner) {
    throw new Error(`Credential "${EMAIL_CREDENTIAL_NAME}" is missing owner`);
  }
  return owner;
}

function decryptApiKey(value) {
  if (value == null || value === '') return value;
  return decrypt(String(value));
}

function normalizeEmailKeys(rawKeys = []) {
  const keys = [];
  for (const entry of rawKeys) {
    const provider = (entry?.provider || '').trim().toLowerCase();
    const account = (entry?.account || '').trim();
    const apiKey = decryptApiKey(entry?.apiKey);
    if (!provider || !account || !apiKey) continue;
    keys.push({ provider, account, apiKey });
  }
  return keys;
}

class RoundRobinSelector {
  constructor(items) {
    if (!items?.length) {
      throw new Error('RoundRobinSelector requires at least one item');
    }
    this.items = items;
    this.index = 0;
  }

  next() {
    const item = this.items[this.index];
    this.index = (this.index + 1) % this.items.length;
    return item;
  }

  get length() {
    return this.items.length;
  }
}

class EmailAccount {
  constructor({ provider, account, apiKey }, index) {
    this.provider = provider;
    this.account = account;
    this.index = index;
    this.transporter = nodemailer.createTransport({
      ...EmailSender.resolveSmtpConfig(provider, account),
      auth: {
        user: account,
        pass: apiKey.replace(/\s+/g, ''),
      },
    });
  }

  async verify() {
    return this.transporter.verify();
  }

  async sendMail(mailOptions) {
    const from = mailOptions.from || this.account;
    return this.transporter.sendMail({ ...mailOptions, from });
  }
}

class EmailSender {
  constructor(accounts) {
    if (!accounts?.length) {
      throw new Error('EmailSender requires at least one configured account');
    }
    this.accounts = accounts;
    this.selector = new RoundRobinSelector(accounts);
  }

  static resolveSmtpConfig(provider, account) {
    const byProvider = SMTP_SERVERS[provider?.toLowerCase()];
    if (byProvider) return { ...byProvider };

    const domain = account?.split('@')[1]?.toLowerCase();
    const byDomain = domain ? SMTP_SERVERS[domain] : null;
    if (byDomain) return { ...byDomain };

    throw new Error(
      `No SMTP server mapping for provider "${provider}" / domain "${domain || 'unknown'}"`
    );
  }

  static async create() {
    const cred = await getEmailCredential();
    const keys = normalizeEmailKeys(cred.keys);
    if (keys.length === 0) {
      throw new Error(
        `Credential "${EMAIL_CREDENTIAL_NAME}" has no usable entries in \`keys\` array`
      );
    }
    const accounts = keys.map((key, index) => new EmailAccount(key, index));
    return new EmailSender(accounts);
  }

  get accountCount() {
    return this.accounts.length;
  }

  async verifyAll() {
    const results = await Promise.allSettled(this.accounts.map((a) => a.verify()));
    const failures = results
      .map((result, i) => ({ result, account: this.accounts[i].account }))
      .filter(({ result }) => result.status === 'rejected');
    if (failures.length > 0) {
      const detail = failures
        .map(({ account, result }) => `${account}: ${result.reason?.message || result.reason}`)
        .join('; ');
      throw new Error(`SMTP verification failed for ${failures.length} account(s): ${detail}`);
    }
    return true;
  }

  static isRateLimitError(err) {
    if (!err) return false;
    if (RATE_LIMIT_CODES.has(err.responseCode)) return true;
    const message = String(err.message || err.response || '');
    return RATE_LIMIT_PATTERNS.some((pattern) => pattern.test(message));
  }

  /**
   * Send one message. Starts at the next round-robin account and retries
   * remaining accounts on rate-limit / quota errors.
   */
  async sendMail(mailOptions) {
    const startIndex = this.selector.index;
    const errors = [];

    for (let attempt = 0; attempt < this.accounts.length; attempt += 1) {
      const account = this.selector.next();
      try {
        const info = await account.sendMail(mailOptions);
        return { info, account: account.account, provider: account.provider };
      } catch (err) {
        errors.push({ account: account.account, error: err });
        if (!EmailSender.isRateLimitError(err)) {
          throw err;
        }
      }
    }

    // Restore selector so the caller's rotation is predictable after a full retry sweep.
    this.selector.index = startIndex;
    const detail = errors.map(({ account, error }) => `${account}: ${error.message}`).join('; ');
    throw new Error(`All email accounts rate-limited or unavailable: ${detail}`);
  }

  /**
   * Send many messages. Assigns each message to the next account via round-robin,
   * runs different accounts in parallel, and sends sequentially within each account
   * to respect per-account rate limits and maximize total quota usage.
   */
  async sendMany(messages) {
    if (!Array.isArray(messages) || messages.length === 0) {
      return [];
    }

    const assignments = messages.map((message) => ({
      message,
      account: this.selector.next(),
    }));

    const byAccount = new Map();
    for (const assignment of assignments) {
      const key = assignment.account.index;
      if (!byAccount.has(key)) byAccount.set(key, []);
      byAccount.get(key).push(assignment);
    }

    const groupResults = await Promise.all(
      [...byAccount.values()].map((group) => this._sendGroupSequential(group))
    );
    return groupResults.flat();
  }

  async _sendGroupSequential(group) {
    const results = [];
    for (const { message, account } of group) {
      try {
        const info = await account.sendMail(message);
        results.push({
          ok: true,
          account: account.account,
          provider: account.provider,
          info,
        });
      } catch (err) {
        if (EmailSender.isRateLimitError(err)) {
          // Fall back to other accounts for this single message.
          const fallback = await this._sendWithFallback(message, account.index);
          results.push(fallback);
        } else {
          results.push({
            ok: false,
            account: account.account,
            provider: account.provider,
            error: err,
          });
        }
      }
    }
    return results;
  }

  async _sendWithFallback(mailOptions, skipIndex) {
    const errors = [];
    for (const account of this.accounts) {
      if (account.index === skipIndex) continue;
      try {
        const info = await account.sendMail(mailOptions);
        return {
          ok: true,
          account: account.account,
          provider: account.provider,
          info,
          fallback: true,
        };
      } catch (err) {
        errors.push({ account: account.account, error: err });
        if (!EmailSender.isRateLimitError(err)) {
          return {
            ok: false,
            account: account.account,
            provider: account.provider,
            error: err,
          };
        }
      }
    }
    const detail = errors.map(({ account, error }) => `${account}: ${error.message}`).join('; ');
    return {
      ok: false,
      error: new Error(`All fallback accounts failed: ${detail}`),
    };
  }
}

/**
 * Send mail to the credential owner (`email.owner` in credentials.json).
 * Uses round-robin SMTP keys from `email.keys`.
 *
 * @param {Object} mailOptions - nodemailer options (subject, text, html, …); `to` is set from owner
 * @param {EmailSender} [sender] - optional existing sender instance
 */
export async function sendEmailOwner(mailOptions = {}, sender = null) {
  const owner = await getEmailOwner();
  const emailSender = sender ?? (await EmailSender.create());
  const { to: _ignored, ...rest } = mailOptions;
  return emailSender.sendMail({ ...rest, to: owner });
}

export default EmailSender;
