const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');
const { E } = require('../emojis');
const { log } = require('../utils/logger');

const KINDS = [
  { name: 'No delete (posts are left alone)', value: 'bypass' },
  { name: 'Mention allowed (may mention roles / members)', value: 'mention' },
];
const labelOf = (t, kind) => t(`wl.kind.${kind}`);

module.exports = {
  data: new SlashCommandBuilder()
    .setName('whitelist')
    .setDescription('Whitelist roles/members in product rooms (no delete, or mention allowed)')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((s) => s.setName('add').setDescription('Add a role or member to a whitelist')
      .addStringOption((o) => o.setName('type').setDescription('Whitelist type').setRequired(true).addChoices(...KINDS))
      .addRoleOption((o) => o.setName('role').setDescription('Role'))
      .addUserOption((o) => o.setName('user').setDescription('Member')))
    .addSubcommand((s) => s.setName('remove').setDescription('Remove a role or member from a whitelist')
      .addStringOption((o) => o.setName('type').setDescription('Whitelist type').setRequired(true).addChoices(...KINDS))
      .addRoleOption((o) => o.setName('role').setDescription('Role'))
      .addUserOption((o) => o.setName('user').setDescription('Member')))
    .addSubcommand((s) => s.setName('list').setDescription('Show both whitelists')),

  async execute(i) {
    const sub = i.options.getSubcommand();
    const t = await i18n.forGuild(i.guild.id);

    if (sub === 'list') {
      const wl = await db.getWhitelist(i.guild.id);
      const fmt = (g) => [...[...g.roles].map((id) => `<@&${id}>`), ...[...g.users].map((id) => `<@${id}>`)].join(' ') || '—';
      return ui.sayBox(i, ui.COLORS.brand, t('wl.title', { e: E.shield }),
        t('wl.list_row', { label: labelOf(t, 'bypass'), value: fmt(wl.bypass) }), '---',
        t('wl.list_row', { label: labelOf(t, 'mention'), value: fmt(wl.mention) }),
        t('wl.footer'));
    }

    const kind = i.options.getString('type', true);
    const role = i.options.getRole('role');
    const user = i.options.getUser('user');
    if (!role && !user) return ui.say(i, 'err', t('wl.err_pick'));
    if (role && user) return ui.say(i, 'err', t('wl.err_both'));
    if (role?.id === i.guild.id) return ui.say(i, 'err', t('wl.err_everyone'));
    if (user?.bot) return ui.say(i, 'err', t('wl.err_bot'));

    const targetType = role ? 'role' : 'user';
    const target = role ?? user;
    const label = labelOf(t, kind);
    const mention = role ? `<@&${target.id}>` : `<@${target.id}>`;

    if (sub === 'add') {
      const added = await db.addWhitelist(i.guild.id, kind, targetType, target.id);
      if (!added) return ui.say(i, 'warn', t('wl.already', { mention, label }));
      await log(i.guild, 'settings', 'brand', t('wl.log_title', { e: E.shield }), t('wl.log_added', { mention, label, user: i.user.id }));
      return ui.say(i, 'ok', t('wl.added', { mention, label }));
    }
    const removed = await db.removeWhitelist(i.guild.id, kind, targetType, target.id);
    if (!removed) return ui.say(i, 'warn', t('wl.not_in', { mention, label }));
    await log(i.guild, 'settings', 'brand', t('wl.log_title', { e: E.shield }), t('wl.log_removed', { mention, label, user: i.user.id }));
    return ui.say(i, 'ok', t('wl.removed', { mention, label }));
  },
};
