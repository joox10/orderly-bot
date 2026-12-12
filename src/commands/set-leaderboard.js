const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType, ChannelType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const { E } = require('../emojis');
const { log } = require('../utils/logger');
const i18n = require('../i18n');
const premium = require('../premium');
const leaderboard = require('../features/leaderboard');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('set-leaderboard')
    .setDescription('Premium: keep a seller leaderboard up to date in a channel')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((s) => s.setName('set').setDescription('Choose the channel for the leaderboard')
      .addChannelOption((o) => o.setName('channel').setDescription('Where the leaderboard lives').addChannelTypes(ChannelType.GuildText).setRequired(true)))
    .addSubcommand((s) => s.setName('off').setDescription('Stop updating the leaderboard')),

  async execute(i) {
    await i.deferReply({ flags: ui.EPH });
    const t = await i18n.forGuild(i.guild.id);
    const settings = await db.getSettings(i.guild.id);

    if (i.options.getSubcommand() === 'off') {
      const old = settings.leaderboard_channel_id && settings.leaderboard_message_id
        ? await i.client.channels.fetch(settings.leaderboard_channel_id).then((c) => c?.messages.fetch(settings.leaderboard_message_id)).catch(() => null)
        : null;
      await old?.delete().catch(() => {});
      await db.setSetting(i.guild.id, 'leaderboard_channel_id', null);
      await db.setSetting(i.guild.id, 'leaderboard_message_id', null);
      return ui.say(i, 'ok', t('leaderboard.off'));
    }

    const plan = await premium.getPlan(i.guild.id);
    if (!plan.premium) return ui.say(i, 'warn', t('premium.feature_locked'));
    const channel = i.options.getChannel('channel', true);
    const me = channel.permissionsFor(i.guild.members.me);
    if (!me?.has([P.ViewChannel, P.SendMessages])) return ui.say(i, 'err', t('leaderboard.no_access', { channel: channel.id }));

    if (settings.leaderboard_channel_id !== channel.id) await db.setSetting(i.guild.id, 'leaderboard_message_id', null);
    await db.setSetting(i.guild.id, 'leaderboard_channel_id', channel.id);
    const ok = await leaderboard.refresh(i.client, i.guild.id).catch((e) => { console.error('[leaderboard]', e.message); return false; });
    if (!ok) return ui.say(i, 'err', t('leaderboard.failed'));
    await log(i.guild, 'settings', 'brand', `## ${E.settings} ${t('leaderboard.log_title')}`, t('leaderboard.log_body', { channel: channel.id, by: i.user.id }));
    return ui.say(i, 'ok', t('leaderboard.saved', { channel: channel.id }));
  },
};
