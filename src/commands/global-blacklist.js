// Bot-owner tool: block a user from opening tickets and posting in every server that uses Orderly.
const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType, MessageFlags } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');
const premium = require('../premium');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('global-blacklist')
    .setDescription('Bot owner only: block a user in every server')
    .setDefaultMemberPermissions(P.Administrator)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((s) => s.setName('add').setDescription('Block a user everywhere')
      .addUserOption((o) => o.setName('user').setDescription('The user').setRequired(true))
      .addStringOption((o) => o.setName('reason').setDescription('Private reason (only you see it)').setMaxLength(300)))
    .addSubcommand((s) => s.setName('remove').setDescription('Unblock a user')
      .addUserOption((o) => o.setName('user').setDescription('The user').setRequired(true)))
    .addSubcommand((s) => s.setName('check').setDescription('Is this user blocked?')
      .addUserOption((o) => o.setName('user').setDescription('The user').setRequired(true)))
    .addSubcommand((s) => s.setName('list').setDescription('Everyone who is blocked')),

  async execute(i) {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const t = await i18n.forGuild(i.guild.id);
    if (!(await premium.isBotOwner(i.client, i.user.id))) return ui.say(i, 'err', t('premium.owner_only'));

    const sub = i.options.getSubcommand();
    if (sub === 'list') {
      const rows = await db.listGlobalBans();
      if (!rows.length) return ui.say(i, 'info', t('gban.empty'));
      const lines = rows.slice(0, 40).map((r) => `<@${r.user_id}> \`${r.user_id}\`${r.reason ? ` — ${r.reason}` : ''}`);
      return ui.say(i, 'info', `${t('gban.list_title', { count: rows.length })}\n${lines.join('\n')}`);
    }

    const user = i.options.getUser('user', true);
    if (sub === 'check') {
      const row = await db.getGlobalBan(user.id);
      return ui.say(i, row ? 'warn' : 'ok', row ? t('gban.is_banned', { user: user.id, reason: row.reason || '—' }) : t('gban.not_banned', { user: user.id }));
    }
    if (sub === 'add') {
      if (user.id === i.user.id || user.bot) return ui.say(i, 'err', t('gban.bad_target'));
      if (await premium.isBotOwner(i.client, user.id)) return ui.say(i, 'err', t('gban.bad_target'));
      await db.addGlobalBan(user.id, i.options.getString('reason'), i.user.id);
      return ui.say(i, 'ok', t('gban.added', { user: user.id }));
    }
    const removed = await db.removeGlobalBan(user.id);
    return ui.say(i, removed ? 'ok' : 'warn', removed ? t('gban.removed', { user: user.id }) : t('gban.not_banned', { user: user.id }));
  },
};
