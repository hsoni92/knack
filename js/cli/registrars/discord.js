import chalk from 'chalk';
import path from 'path';
import { fonts } from '../../common.js';
import { getDiscordChannel, botInviteUrl, withDiscordSession } from '../../messaging/discord.js';

async function resolveChannelId(name) {
    return getDiscordChannel(name || 'KNACK');
}

const DEFAULT_READ_LIMIT = 50;
const AUTHOR_PALETTE = [
    [129, 199, 245],
    [186, 154, 255],
    [255, 183, 77],
    [129, 199, 132],
    [255, 138, 128],
    [128, 222, 234],
    [255, 213, 79],
    [244, 143, 177],
];

function authorPaint(name) {
    let hash = 0;
    for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    const [r, g, b] = AUTHOR_PALETTE[hash % AUTHOR_PALETTE.length];
    return chalk.rgb(r, g, b);
}

function dayKey(timestamp) {
    const date = new Date(timestamp);
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function dayLabel(timestamp) {
    const date = new Date(timestamp);
    const weekday = date.toLocaleDateString('en-GB', { weekday: 'short' });
    const month = date.toLocaleDateString('en-GB', { month: 'short' });
    return `${weekday} ${date.getDate()} ${month}`;
}

function clock(timestamp) {
    return new Date(timestamp).toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    });
}

function wrapText(text, width) {
    const limit = Math.max(8, width);
    const lines = [];
    for (const raw of String(text).split('\n')) {
        const words = raw.split(/\s+/).filter(Boolean);
        if (words.length === 0) {
            lines.push('');
            continue;
        }
        let line = '';
        for (const word of words) {
            if (word.length > limit) {
                if (line) lines.push(line);
                for (let i = 0; i < word.length; i += limit) {
                    lines.push(word.slice(i, i + limit));
                }
                line = '';
                continue;
            }
            const next = line ? `${line} ${word}` : word;
            if (next.length > limit) {
                lines.push(line);
                line = word;
            } else {
                line = next;
            }
        }
        if (line) lines.push(line);
    }
    return lines.length ? lines : [''];
}

function fitAuthor(name, width) {
    if (name.length <= width) return name.padEnd(width, ' ');
    return `${name.slice(0, width - 1)}…`;
}

function messageSegments(message) {
    const segments = [];
    if (message.content) {
        for (const line of message.content.split('\n')) segments.push({ text: line, muted: false });
    }
    const extras = [...message.attachments, ...message.embeds];
    if (extras.length) segments.push({ text: extras.join('  '), muted: true });
    if (segments.length === 0) segments.push({ text: '·', muted: true });
    return segments;
}

export function renderDiscordTranscript(messages, { channel = 'KNACK' } = {}) {
    const chronological = [...messages].reverse();
    const countLabel = chronological.length === 1 ? '1 message' : `${chronological.length} messages`;
    const header = `${fonts.text(`# ${channel}`, 'CYAN')}  ${chalk.gray('·')}  ${chalk.gray(countLabel)}`;
    const columns = process.stdout.columns || 80;
    const longest = chronological.reduce((max, message) => Math.max(max, message.author.length), 6);
    const authorWidth = Math.min(18, Math.max(6, longest));
    const gutter = '  ';
    const contentWidth = Math.max(8, columns - 5 - gutter.length - authorWidth - gutter.length);
    const indent = ' '.repeat(5 + gutter.length + authorWidth + gutter.length);
    const out = [header, ''];
    let lastDay = null;

    for (const message of chronological) {
        if (message.createdTimestamp != null && dayKey(message.createdTimestamp) !== lastDay) {
            lastDay = dayKey(message.createdTimestamp);
            out.push(chalk.gray(`── ${dayLabel(message.createdTimestamp)} ──`));
        }
        const time = message.createdTimestamp != null ? clock(message.createdTimestamp) : '     ';
        const author = authorPaint(message.author)(fitAuthor(message.author, authorWidth));
        const body = [];
        for (const segment of messageSegments(message)) {
            for (const piece of wrapText(segment.text, contentWidth)) {
                body.push(segment.muted ? chalk.gray(piece) : piece);
            }
        }
        body.forEach((line, index) => {
            if (index === 0) out.push(`${chalk.gray(time)}${gutter}${author}${gutter}${line}`);
            else out.push(`${indent}${line}`);
        });
    }

    return out.join('\n');
}

export function register(program) {
    const discordCmd = program.command('discord').description('Manage Discord operations');
    discordCmd
        .command('send')
        .description('Send a message to Discord')
        .argument('[content...]', 'Message content')
        .option('-c, --channel <name>', 'Channel key in credentials.json (default: KNACK)', 'KNACK')
        .action(async (content, opts) => {
            const text = content.join(' ').trim();
            if (!text) {
                console.error('discord send: message content is required');
                process.exit(1);
            }
            const channelId = await resolveChannelId(opts.channel);
            await withDiscordSession(async (dbot) => {
                await dbot.sendMessage(channelId, text);
            });
            console.log(fonts.text(`Sent message to #${opts.channel}`, 'GREEN'));
        });

    discordCmd
        .command('send-file')
        .alias('sendfile')
        .description('Upload file(s) to a Discord channel')
        .argument('<paths...>', 'One or more local file paths')
        .option('-c, --channel <name>', 'Channel key in credentials.json (default: KNACK)', 'KNACK')
        .option('-m, --message <text>', 'Optional caption sent with the file(s)')
        .action(async (paths, opts) => {
            if (!paths?.length) {
                console.error('discord send-file: at least one file path is required');
                process.exit(1);
            }
            const channelId = await resolveChannelId(opts.channel);
            await withDiscordSession(async (dbot) => {
                await dbot.sendFile(channelId, paths, { content: opts.message });
            });
            const names = paths.map((p) => path.basename(p)).join(', ');
            const channelLabel = opts.channel || 'KNACK';
            console.log(
                fonts.text(`Uploaded ${paths.length} file(s) to #${channelLabel}: ${names}`, 'GREEN'),
            );
        });

    discordCmd
        .command('read')
        .description('Read messages from Discord')
        .option('-l, --limit <n>', 'Number of recent messages', String(DEFAULT_READ_LIMIT))
        .option('-c, --channel <name>', 'Channel key in credentials.json (default: KNACK)', 'KNACK')
        .action(async (opts) => {
            const parsed = parseInt(opts.limit, 10);
            const limit = Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_READ_LIMIT;
            const channelId = await resolveChannelId(opts.channel);
            const messages = await withDiscordSession(async (dbot) =>
                dbot.fetchAllMessages(channelId, false, limit, 'transcript'),
            );
            console.log(renderDiscordTranscript(messages, { channel: opts.channel || 'KNACK' }));
        });
    discordCmd
        .command('invite')
        .description('Invite the bot to a server')
        .action(async () => {
            const inviteUrl = await botInviteUrl();
            console.log(inviteUrl);
        });
}
