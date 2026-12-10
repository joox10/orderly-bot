const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, InteractionContextType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('set-ratings')
    .setDescription('Set the ratings room (if not set, ratings go to the logs room)')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addChannelOption((o) => o.setName('channel').setDescription('Ratings room')
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true)),

  async execute(i) {
    const t = await i18n.forGuild(i.guild.id);
    const channel = i.options.getChannel('channel', true);
    const missing = channel.permissionsFor(i.guild.members.me).missing([P.ViewChannel, P.SendMessages]);
    if (missing.length) return ui.say(i, 'err', t('cfg.ratings.bot_missing', { channel: channel.id, list: missing.join('`, `') }));
    await db.setSetting(i.guild.id, 'ratings_channel_id', channel.id);
    return ui.say(i, 'ok', t('cfg.ratings.set', { channel: channel.id }));
  },
};
