// App password generation link:
// https://login.aol.com/myaccount/security
// https://id.yandex.com/security/app-passwords

import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';

class EmailReader {
    constructor({ host, port = 993, secure = true, auth }) {
        this.client = new ImapFlow({
            host,
            port,
            secure,
            auth,
            logger: false,
        });
    }

    static getImapServer(email) {
        var domain = email.split('@')[1].toLowerCase();
        var imapServers = {
            'gmail.com': 'imap.gmail.com',
            'outlook.com': 'imap-mail.outlook.com',
            'proton.me': 'mail.proton.me',
            'protonmail.com': 'mail.proton.me',
            'yahoo.com': 'imap.mail.yahoo.com',
            'zoho.com': 'imap.zoho.com',
            'icloud.com': 'imap.mail.me.com',
            'me.com': 'imap.mail.me.com',
            'gmx.com': 'imap.gmx.com',
            'tutanota.com': 'mail.tutanota.com',
            'mail.com': 'imap.mail.com',
            'yandex.com': 'imap.yandex.com',
            'aol.com': 'imap.aol.com',
            'posteo.de': 'posteo.de',
            'rediffmail.com': 'imap.rediffmail.com',
            'hushmail.com': 'imap.hushmail.com'
        };
        return imapServers[domain] || null;
    }

    async connect() {
        try {
            await this.client.connect();
        } catch (err) {
            console.error(`Failed to connect to imap server, ${err.message}`);
        }
    }

    async readInbox(limit = 10) {
        await this.connect();

        let lock = await this.client.getMailboxLock('INBOX');
        try {
            const messages = [];
            for await (let message of this.client.fetch(
                { seen: false }, // Change to { seen: false } for unread emails if needed
                { envelope: true, source: true } // Fetch raw source for parsing
            )) {
                // Parse the raw email source with mailparser
                const parsed = await simpleParser(message.source);
                const email = {
                    subject: message.envelope.subject || 'No subject',
                    from: message.envelope.from.map(f => `${f.name || ''} <${f.address}>`).join(', '),
                    date: message.envelope.date,
                    snippet: parsed.text ? parsed.text.slice(0, 200) : parsed.html ? parsed.html.slice(0, 200) : 'No content available',
                    body: parsed.text || parsed.html || 'No body available' // Prefer plain text, fallback to HTML
                };

                messages.push(email);
                if (messages.length >= limit) break;
            }

            return messages;
        } finally {
            lock.release();
            await this.client.logout();
        }
    }

    async readSentMail(limit = 5) {
        await this.connect();

        // Gmail's Sent folder
        const sentFolder = '[Gmail]/Sent Mail'; // or 'Sent' depending on the account

        let lock = await this.client.getMailboxLock(sentFolder);
        try {
            const messages = [];
            for await (let message of this.client.fetch(
                { seen: true },
                { envelope: true, source: true }
            )) {
                messages.push({
                    subject: message.envelope.subject,
                    from: message.envelope.from.map(f => `${f.name} <${f.address}>`).join(', '),
                    to: message.envelope.to?.map(f => `${f.name} <${f.address}>`).join(', ') || '',
                    date: message.envelope.date,
                    raw: message.source.toString()
                });

                if (messages.length >= limit) break;
            }

            return messages;
        } finally {
            lock.release();
            await this.client.logout();
            console.log('Disconnected');
        }
    }

    async listMailboxes() {
        await this.connect();

        const boxes = await this.client.list();
        for (let box of boxes) {
            console.log(`Mailbox: ${box.path}`);
        }

        await this.client.logout();
    }
};

export default EmailReader;

/* Example Usage:

const emailReader = new EmailReader({
  host: 'imap.gmail.com',
  auth: {
    user: '*****',
    pass: '*****' // Use an App Password if using Gmail
  }
});

*/
