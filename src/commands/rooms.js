const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType } = require('discord.js');
const ui = require('../utils/ui');
const rooms = require('../features/rooms');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('rooms')
    .setDescription('Show the status of product rooms: mention, roles, line, and problems')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild),

  async execute(i) {
    await i.deferReply();
    return i.editReply({ components: await rooms.roomsView(i.guild, 0), flags: ui.V2, allowedMentions: { parse: [] } });
  },
};
