import os from 'os';
import { sendEmailOwner } from '../../mailing/smtp.js';

async function sendOwnerEmail(content) {
    const text = content.join(' ');
    const subject = `knack-${new Date().toISOString()} ${os.hostname()}`;
    const result = await sendEmailOwner({ subject, text });
    console.log(`Sent to owner (via ${result.account}): ${result.info.messageId}`);
}

export function register(program) {
    const emailCmd = program.command('email').description('Send email via Knack SMTP');

    emailCmd
        .argument('[content...]', 'Message body')
        .action(sendOwnerEmail);

    emailCmd
        .command('send')
        .description('Send a message to the credential owner')
        .argument('[content...]', 'Message body')
        .action(sendOwnerEmail);
}
