const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType, ChannelType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('set-rep')
    .setDescription('Choose the channel where every new +rep is announced')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((s) => s.setName('set').setDescription('Pick the channel')
      .addChannelOption((o) => o.setName('channel').setDescription('Rep channel').addChannelTypes(ChannelType.GuildText).setRequired(true)))
    .addSubcommand((s) => s.setName('off').setDescription('Stop announcing reps (they are still counted)')),

  async execute(i) {
    await i.deferReply({ flags: ui.EPH });
    const t = await i18n.forGuild(i.guild.id);
    if (i.options.getSubcommand() === 'off') {
      await db.setSetting(i.guild.id, 'rep_channel_id', null);
      return ui.say(i, 'ok', t('rep.set_off'));
    }
    const channel = i.options.getChannel('channel', true);
    if (!channel.permissionsFor(i.guild.members.me)?.has([P.ViewChannel, P.SendMessages])) return ui.say(i, 'err', t('rep.no_access', { channel: channel.id }));
    await db.setSetting(i.guild.id, 'rep_channel_id', channel.id);
    return ui.say(i, 'ok', t('rep.set_on', { channel: channel.id }));
  },
};
