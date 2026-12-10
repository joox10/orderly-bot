const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, InteractionContextType, MessageFlags } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');
const rooms = require('../features/rooms');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('room-preview')
    .setDescription('Preview how a post looks in a room (mention, line, sample attachment, buttons)')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addChannelOption((o) => o.setName('channel').setDescription('Room')
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true)),

  async execute(i) {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const t = await i18n.forGuild(i.guild.id);
    const channel = i.options.getChannel('channel', true);
    const room = await db.getRoom(channel.id);
    if (!room || room.guild_id !== i.guild.id) return ui.say(i, 'warn', t('room.preview.err_not_added'));
    return rooms.sendPreview(i, room, { confirmable: !room.enabled });
  },
};
