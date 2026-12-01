import fs from 'fs';
import path from 'path';
import { Client, IntentsBitField, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, AttachmentBuilder } from 'discord.js';
import { pick } from 'lodash-es';
import { readlineInstance } from '../common.js';
import { credential } from '../managers/credentialManager.js';

const DISCORD_CREDENTIAL_NAME = 'discord';
const BOT_INVITE_PERMISSIONS = '8515702525261888';

export async function getDiscordCredential() {
  const cred = await credential.getByName(DISCORD_CREDENTIAL_NAME);
  if (!cred) {
    throw new Error(`Credential "${DISCORD_CREDENTIAL_NAME}" not found in credentials.json`);
  }
  return cred;
}

/** Channel IDs from `discord.channels` in credentials.json (e.g. `{ "KNACK": "…" }`). */
export async function getDiscordChannels() {
  const cred = await getDiscordCredential();
  if (!cred.channels || typeof cred.channels !== 'object') {
    throw new Error(`Credential "${DISCORD_CREDENTIAL_NAME}" is missing channels`);
  }
  return { ...cred.channels };
}

export async function getDiscordChannel(name) {
  const channels = await getDiscordChannels();
  const channelId = channels[name];
  if (!channelId) {
    throw new Error(`Credential "${DISCORD_CREDENTIAL_NAME}" channels.${name} is not set`);
  }
  return channelId;
}

export async function botInviteUrl() {
  const cred = await getDiscordCredential();
  if (!cred.appId) {
    throw new Error(`Credential "${DISCORD_CREDENTIAL_NAME}" is missing appId`);
  }
  return `https://discord.com/oauth2/authorize?client_id=${cred.appId}&permissions=${BOT_INVITE_PERMISSIONS}&integration_type=0&scope=bot`;
}

export async function createDiscordBot() {
  const cred = await getDiscordCredential();
  if (!cred.token) {
    throw new Error(`Credential "${DISCORD_CREDENTIAL_NAME}" is missing token`);
  }
  return new DiscordBot(cred.token);
}

/** Log in, run a callback, then tear down the Discord client. */
export async function withDiscordSession(run, { quiet = true } = {}) {
  const dbot = await createDiscordBot();
  await dbot.start({ quiet });
  try {
    return await run(dbot);
  } finally {
    await dbot.stop();
  }
}

function toTranscriptMessage(item) {
  const attachments = [];
  if (item?.attachments) {
    for (const attachment of item.attachments.values()) {
      if (attachment?.name) attachments.push(attachment.name);
    }
  }
  const embeds = [];
  for (const embed of item?.embeds || []) {
    if (embed?.title) embeds.push(embed.title);
  }
  return {
    author: item?.author?.username || 'unknown',
    content: item?.content || '',
    createdTimestamp: item?.createdTimestamp ?? null,
    attachments,
    embeds,
  };
}

const askQuestion = (question) => {
  return new Promise((resolve) => {
    readlineInstance.question(question, (answer) => {
      resolve(answer.trim());
    });
  });
};

class DiscordBot {
  constructor(token) {
    if (!token) {
      throw new Error('Discord bot token is required');
    }
    this.client = new Client({
      intents: [
        IntentsBitField.Flags.Guilds,
        IntentsBitField.Flags.GuildMembers,
        IntentsBitField.Flags.GuildMessages,
        IntentsBitField.Flags.MessageContent,
        IntentsBitField.Flags.DirectMessages,
      ],
    });
    this.token = token;
  }

  // Start the bot and log in
  async start({ quiet = false } = {}) {
    try {
      await this.client.login(this.token);
      if (!quiet) {
        console.log(`Logged in as ${this.client.user.tag}`);
      }
    } catch (error) {
      throw new Error(`Failed to login: ${error.message}`);
    }
  }

  async stop() {
    try {
      await this.client.destroy();
    } catch {
      /* ignore */
    }
  }

  // Set up event listeners
  onReady(callback) {
    this.client.once('ready', callback);
  }

  onMessageCreate(callback) {
    this.client.on('messageCreate', callback);
  }

  async startChatInstance(channelId) {
    while (true) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      const existingMessages = await this.fetchAllMessages(channelId, true);
      console.clear();
      existingMessages.reverse().forEach(item => console.log(item));
      console.log('\n----------------------------------\n')
      const message = (await askQuestion('')).trim();
      if (!message) {
        console.log('Cannot send empty message.');
      } else {
        this.sendMessage(channelId, message);
      }
    }
  }

  // Send a message to a channel
  async sendMessage(channelId, content, embeds = [], components = []) {
    try {
      const channel = await this.client.channels.fetch(channelId);
      if (!channel.isTextBased()) throw new Error('Channel is not text-based');
      return await channel.send({ content, embeds, components });
    } catch (error) {
      throw new Error(`Failed to send message: ${error.message}`);
    }
  }

  /**
   * Send one or more local files to a channel.
   * @param {string} channelId
   * @param {string|string[]} filePaths
   * @param {{ content?: string }} [options]
   */
  async sendFile(channelId, filePaths, options = {}) {
    try {
      const pathsList = Array.isArray(filePaths) ? filePaths : [filePaths];
      if (!pathsList.length) {
        throw new Error('At least one file path is required');
      }

      const attachments = [];
      const names = [];
      for (const filePath of pathsList) {
        const resolved = path.resolve(filePath);
        if (!fs.existsSync(resolved)) throw new Error(`File not found: ${filePath}`);
        const stat = fs.statSync(resolved);
        if (!stat.isFile()) throw new Error(`Path is not a file: ${filePath}`);
        attachments.push(new AttachmentBuilder(resolved));
        names.push(path.basename(resolved));
      }

      const channel = await this.client.channels.fetch(channelId);
      if (!channel.isTextBased()) throw new Error('Channel is not text-based');

      const content = options.content?.trim() || undefined;
      return await channel.send({ content, files: attachments });
    } catch (error) {
      throw new Error(`Failed to send file: ${error.message}`);
    }
  }

  // Send an embed message
  async sendEmbed(channelId, title, description, color = '#0099ff', fields = []) {
    const embed = new EmbedBuilder()
      .setTitle(title)
      .setDescription(description)
      .setColor(color)
      .setTimestamp();
    if (fields.length) embed.addFields(fields);
    return this.sendMessage(channelId, null, [embed]);
  }

  // Send a message with buttons
  async sendButtonMessage(channelId, content, buttons = []) {
    const row = new ActionRowBuilder().addComponents(
      buttons.map(btn =>
        new ButtonBuilder()
          .setCustomId(btn.customId)
          .setLabel(btn.label)
          .setStyle(btn.style || ButtonStyle.Primary)
      )
    );
    return this.sendMessage(channelId, content, [], [row]);
  }

  // Fetch a channel's details
  async getChannel(channelId) {
    try {
      return await this.client.channels.fetch(channelId);
    } catch (error) {
      throw new Error(`Failed to fetch channel: ${error.message}`);
    }
  }

  // Fetch all messages from a channel.
  // view: 'text' | 'pick' | 'transcript'
  async fetchAllMessages(channelId, onlyText = false, limit = Infinity, view) {
    try {
      const channel = await this.getChannel(channelId);
      if (!channel.isTextBased()) throw new Error('Channel is not text-based');

      const resolvedView = view || (onlyText ? 'text' : 'pick');

      let messages = [];
      let lastMessageId = null;

      while (true) {
        const fetchedMessages = await channel.messages.fetch({
          limit: Math.min(100, limit - messages.length),
          ...(lastMessageId && { before: lastMessageId }),
        });

        if (fetchedMessages.size === 0) break;

        messages = [...messages, ...fetchedMessages.values()];
        lastMessageId = fetchedMessages.last().id;

        if (fetchedMessages.size < 100 || messages.length >= limit) break;
      }

      if (resolvedView === 'transcript') {
        return messages.map(toTranscriptMessage);
      }
      if (resolvedView === 'text') {
        return messages.map(item => `${item?.author?.username || ''}: ${item?.content || ''}`);
      }
      return messages.map(item => pick(item, [
        'channelId', 'guildId', 'id', 'createdTimestamp',
        'content', 'author.username', 'mentions.everyone', 'mentions.users',
        'editedTimestamp', 'mentions.roles',
      ]));
    } catch (error) {
      throw new Error(`Failed to fetch messages: ${error.message}`);
    }
  }

  // Fetch a guild's details
  async getGuild(guildId) {
    try {
      return await this.client.guilds.fetch(guildId);
    } catch (error) {
      throw new Error(`Failed to fetch guild: ${error.message}`);
    }
  }

  // Create a channel in a guild
  async createChannel(guildId, name, type = 'GUILD_TEXT', options = {}) {
    try {
      const guild = await this.getGuild(guildId);
      return await guild.channels.create({ name, type, ...options });
    } catch (error) {
      throw new Error(`Failed to create channel: ${error.message}`);
    }
  }

  // Kick a member from a guild
  async kickMember(guildId, userId, reason = '') {
    try {
      const guild = await this.getGuild(guildId);
      return await guild.members.kick(userId, reason);
    } catch (error) {
      throw new Error(`Failed to kick member: ${error.message}`);
    }
  }

  // Ban a member from a guild
  async banMember(guildId, userId, options = { deleteMessageDays: 0, reason: '' }) {
    try {
      const guild = await this.getGuild(guildId);
      return await guild.members.ban(userId, options);
    } catch (error) {
      throw new Error(`Failed to ban member: ${error.message}`);
    }
  }

  // Fetch a user's details
  async getUser(userId) {
    try {
      return await this.client.users.fetch(userId);
    } catch (error) {
      throw new Error(`Failed to fetch user: ${error.message}`);
    }
  }

  // Send a direct message
  async sendDM(userId, content, embeds = [], components = []) {
    try {
      const user = await this.getUser(userId);
      return await user.send({ content, embeds, components });
    } catch (error) {
      throw new Error(`Failed to send DM: ${error.message}`);
    }
  }

  // Edit a message
  async editMessage(channelId, messageId, content, embeds = [], components = []) {
    try {
      const channel = await this.getChannel(channelId);
      const message = await channel.messages.fetch(messageId);
      return await message.edit({ content, embeds, components });
    } catch (error) {
      throw new Error(`Failed to edit message: ${error.message}`);
    }
  }

  // Delete a message
  async deleteMessage(channelId, messageId) {
    try {
      const channel = await this.getChannel(channelId);
      const message = await channel.messages.fetch(messageId);
      return await message.delete();
    } catch (error) {
      throw new Error(`Failed to delete message: ${error.message}`);
    }
  }

  // Add a role to a member
  async addRole(guildId, userId, roleId, reason = '') {
    try {
      const guild = await this.getGuild(guildId);
      const member = await guild.members.fetch(userId);
      return await member.roles.add(roleId, reason);
    } catch (error) {
      throw new Error(`Failed to add role: ${error.message}`);
    }
  }

  // Remove a role from a member
  async removeRole(guildId, userId, roleId, reason = '') {
    try {
      const guild = await this.getGuild(guildId);
      const member = await guild.members.fetch(userId);
      return await member.roles.remove(roleId, reason);
    } catch (error) {
      throw new Error(`Failed to remove role: ${error.message}`);
    }
  }
}

export default DiscordBot;
