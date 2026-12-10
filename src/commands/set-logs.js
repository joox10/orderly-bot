const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, InteractionContextType, MessageFlags } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');
const { E } = require('../emojis');
const { CATEGORIES, categoryLabel, log } = require('../utils/logger');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('set-logs')
    .setDescription('Set the log rooms for each type (no options = show current setup)')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addStringOption((o) => o.setName('type').setDescription('Log type')
      .addChoices(
        { name: 'Default (any type without a room)', value: 'default' },
        { name: 'Posts and copies', value: 'posts' },
        { name: 'Reports', value: 'reports' },
        { name: 'Warnings', value: 'warnings' },
        { name: 'Settings and rooms', value: 'settings' },
        { name: 'Tickets', value: 'tickets' },
        { name: 'Transcripts', value: 'transcripts' },
      ))
    .addChannelOption((o) => o.setName('channel').setDescription('The room')
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
    .addBooleanOption((o) => o.setName('clear').setDescription('Remove the room for this type (falls back to default)')),

  async execute(i) {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const t = await i18n.forGuild(i.guild.id);
    const type = i.options.getString('type');
    const channel = i.options.getChannel('channel');
    const clear = i.options.getBoolean('clear');
    const s = await db.getSettings(i.guild.id);

    if (type && (channel || clear)) {
      if (channel) {
        const missing = channel.permissionsFor(i.guild.members.me).missing([P.ViewChannel, P.SendMessages, P.AttachFiles]);
        if (missing.length) return ui.say(i, 'err', t('cfg.logs.bot_missing', { channel: channel.id, list: missing.join('`, `') }));
      }
      if (type === 'default') {
        await db.setSetting(i.guild.id, 'logs_channel_id', channel ? channel.id : null);
      } else {
        const next = { ...(s.log_channels ?? {}) };
        if (channel) next[type] = channel.id; else delete next[type];
        await db.setSetting(i.guild.id, 'log_channels', next);
      }
      await log(i.guild, 'settings', 'brand', t('cfg.logs.changed_title', { e: E.settings }),
        t('cfg.logs.changed_body', {
          type: type === 'default' ? t('cfg.logs.default') : categoryLabel(t.lang, type), room: channel ? `<#${channel.id}>` : t('cfg.logs.removed'), user: i.user.id,
        }));
    } else if (type) {
      return ui.say(i, 'err', t('cfg.logs.err_pick'));
    }

    const fresh = await db.getSettings(i.guild.id);
    const rows = Object.keys(CATEGORIES).map((k) => {
      const id = fresh.log_channels?.[k];
      return `**${categoryLabel(t.lang, k)}:** ${id ? `<#${id}>` : fresh.logs_channel_id ? t('cfg.logs.default_suffix', { id: fresh.logs_channel_id }) : '—'}`;
    });
    return i.editReply({
      components: [ui.box(ui.COLORS.brand, t('cfg.logs.title', { e: E.list }),
        t('cfg.logs.default_row', { value: fresh.logs_channel_id ? `<#${fresh.logs_channel_id}>` : '—' }), '---', rows.join('\n'),
        t('cfg.logs.footer'))],
      flags: ui.V2, allowedMentions: { parse: [] },
    });
  },
};
