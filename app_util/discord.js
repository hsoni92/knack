import { Client, IntentsBitField, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';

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
