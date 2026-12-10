const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const { E } = require('../emojis');
const { log } = require('../utils/logger');
const i18n = require('../i18n');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('blacklist')
    .setDescription('Block members from opening tickets')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((c) => c.setName('add').setDescription('Block a member')
      .addUserOption((o) => o.setName('user').setDescription('The member').setRequired(true))
      .addStringOption((o) => o.setName('reason').setDescription('The reason').setMaxLength(200)))
    .addSubcommand((c) => c.setName('remove').setDescription('Unblock a member')
      .addUserOption((o) => o.setName('user').setDescription('The member').setRequired(true)))
    .addSubcommand((c) => c.setName('list').setDescription('Show blocked members')),

  async execute(i) {
    const sub = i.options.getSubcommand();
    const t = await i18n.forGuild(i.guild.id);
    if (sub === 'list') {
      const rows = await db.listBlacklist(i.guild.id);
      return ui.say(i, 'info', rows.length ? rows.slice(0, 25).map((r) => `<@${r.user_id}>${r.reason ? ` — ${ui.safe(r.reason)}` : ''}`).join('\n') : t('bl.list_empty'));
    }
    const user = i.options.getUser('user', true);
    if (sub === 'add') {
      await db.addBlacklist(i.guild.id, user.id, i.options.getString('reason'), i.user.id);
      await log(i.guild, 'settings', 'warn', `## ${E.blacklist} ${t('bl.log_added_title')}`, t('bl.log_body', { user: user.id, by: i.user.id }));
      return ui.say(i, 'ok', t('bl.added', { user: user.id }));
    }
    const done = await db.removeBlacklist(i.guild.id, user.id);
    if (done) await log(i.guild, 'settings', 'ok', `## ${E.ok} ${t('bl.log_removed_title')}`, t('bl.log_body', { user: user.id, by: i.user.id }));
    return done ? ui.say(i, 'ok', t('bl.removed')) : ui.say(i, 'warn', t('bl.not_found'));
  },
};
