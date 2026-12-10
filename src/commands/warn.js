const { SlashCommandBuilder, InteractionContextType, MessageFlags } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const w = require('../features/warnings');
const i18n = require('../i18n');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Manage member warnings (admins or /warn-roles roles)')
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((c) => c.setName('add').setDescription('Add a manual warning')
      .addUserOption((o) => o.setName('user').setDescription('The member').setRequired(true))
      .addStringOption((o) => o.setName('reason').setDescription('Reason').setMaxLength(500).setRequired(true))
      .addIntegerOption((o) => o.setName('days').setDescription('Warning duration in days (default from /warn-settings)').setMinValue(1).setMaxValue(365)))
    .addSubcommand((c) => c.setName('remove').setDescription('Cancel a warning')
      .addIntegerOption((o) => o.setName('id').setDescription('Warning number').setRequired(true).setMinValue(1)))
    .addSubcommand((c) => c.setName('edit').setDescription('Edit a warning reason or duration')
      .addIntegerOption((o) => o.setName('id').setDescription('Warning number').setRequired(true).setMinValue(1))
      .addStringOption((o) => o.setName('reason').setDescription('New reason').setMaxLength(500))
      .addIntegerOption((o) => o.setName('days').setDescription('New duration in days from now').setMinValue(1).setMaxValue(365)))
    .addSubcommand((c) => c.setName('history').setDescription('Member history: active/expired warnings + reports')
      .addUserOption((o) => o.setName('user').setDescription('The member').setRequired(true))),

  async execute(i) {
    const t = await i18n.forGuild(i.guild.id);
    const settings = await db.getSettings(i.guild.id);
    if (!w.canWarn(i.member, settings)) return ui.say(i, 'err', t('warn.cmd_not_authorized'));
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const sub = i.options.getSubcommand();

    if (sub === 'add') {
      const user = i.options.getUser('user', true);
      if (user.bot) return ui.say(i, 'err', t('warn.cmd_no_bot'));
      const res = await w.issueWarning({
        guild: i.guild, userId: user.id, by: i.user.id, reason: i.options.getString('reason', true), days: i.options.getInteger('days'),
      });
      return ui.say(i, 'ok', `${t('warn.cmd_added', { id: res.warning.id, user: `<@${user.id}>` })} ${res.dmOk ? '' : t('warn.cmd_dm_closed')}${res.action ? `\n${res.action}` : ''}`);
    }
    if (sub === 'remove') {
      const done = await w.removeWarning(i.guild, i.options.getInteger('id', true), i.user.id);
      return done ? ui.say(i, 'ok', t('warn.cmd_removed')) : ui.say(i, 'err', t('warn.cmd_not_found'));
    }
    if (sub === 'edit') {
      const reason = i.options.getString('reason');
      const days = i.options.getInteger('days');
      if (!reason && days == null) return ui.say(i, 'err', t('warn.cmd_need_change'));
      const done = await w.editWarning(i.guild, i.options.getInteger('id', true), i.user.id, { reason, days });
      return done ? ui.say(i, 'ok', t('warn.cmd_edited')) : ui.say(i, 'err', t('warn.cmd_not_found'));
    }
    const user = i.options.getUser('user', true);
    return i.editReply({ components: await w.historyView(i.guild, user.id), flags: ui.V2, allowedMentions: { parse: [] } });
  },
};
