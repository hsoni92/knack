import { Client, IntentsBitField, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { pick } from 'lodash-es';
import { readlineInstance } from './common.js'; // Adjust the import path as necessary


export const ID = {
  CHANNEL: {
    TESTHIVE_ALERTS: '1384230540764516392',
    DEV_GENERAL: '1384416867325706272'
  },
  BOT_INVITE_URL: 'https://discord.com/oauth2/authorize?client_id=1352484638068834414&permissions=125952&integration_type=0&scope=bot'
};

const askQuestion = (question) => {
  return new Promise((resolve) => {
    readlineInstance.question(question, (answer) => {
      resolve(answer.trim());
    });
  });
};

class DiscordBot {
  constructor(token = 'MTM1MjQ4NDYzODA2ODgzNDQxNA.GFuMud.XPnE57x4GpUXSrN3Y4kYGjjscN6wAdxXP7tGHM') {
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
  async start() {
    try {
      await this.client.login(this.token);
      console.log(`Logged in as ${this.client.user.tag}`);
    } catch (error) {
      throw new Error(`Failed to login: ${error.message}`);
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

  // Fetch all messages from a channel
  async fetchAllMessages(channelId, onlyText = false, limit = Infinity) {
    try {
      const channel = await this.getChannel(channelId);
      if (!channel.isTextBased()) throw new Error('Channel is not text-based');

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

      if (onlyText) {
        messages = messages.map(item => `${item?.author?.username || ''}: ${item?.content || ''}`);
      } else {
        messages = messages.map(item => pick(item, [
          'channelId', 'guildId', 'id', 'createdTimestamp',
          'content', 'author.username', 'mentions.everyone', 'mentions.users',
          'editedTimestamp', 'mentions.roles',
        ]));
      }

      return messages;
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
