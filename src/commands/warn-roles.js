const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const { E } = require('../emojis');
const { log } = require('../utils/logger');
const i18n = require('../i18n');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('warn-roles')
    .setDescription('Roles allowed to issue official warnings (admins always allowed)')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((c) => c.setName('add').setDescription('Add a role')
      .addRoleOption((o) => o.setName('role').setDescription('The role').setRequired(true)))
    .addSubcommand((c) => c.setName('remove').setDescription('Remove a role')
      .addRoleOption((o) => o.setName('role').setDescription('The role').setRequired(true)))
    .addSubcommand((c) => c.setName('list').setDescription('Show the roles')),

  async execute(i) {
    const t = await i18n.forGuild(i.guild.id);
    const s = await db.getSettings(i.guild.id);
    const roles = new Set(s.warn_roles ?? []);
    const sub = i.options.getSubcommand();

    if (sub === 'list') {
      return ui.say(i, 'info', roles.size ? t('warn.roles_list', { roles: [...roles].map((id) => `<@&${id}>`).join(' ') }) : t('warn.roles_none'));
    }
    const role = i.options.getRole('role', true);
    if (sub === 'add') {
      if (role.id === i.guild.id) return ui.say(i, 'err', t('warn.roles_no_everyone'));
      roles.add(role.id);
    } else if (!roles.delete(role.id)) {
      return ui.say(i, 'warn', t('warn.roles_not_in_list'));
    }
    await db.setSetting(i.guild.id, 'warn_roles', [...roles]);
    await log(i.guild, 'settings', 'brand', `## ${E.settings} ${t('warn.roles_changed_title')}`, `${sub === 'add' ? t('warn.roles_l_add') : t('warn.roles_l_remove')} <@&${role.id}>\n${t('warn.l_by')} <@${i.user.id}>`);
    return ui.say(i, 'ok', t(sub === 'add' ? 'warn.roles_added' : 'warn.roles_removed', { role: `<@&${role.id}>` }));
  },
};
