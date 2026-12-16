const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const { E } = require('../emojis');
const { log } = require('../utils/logger');
const i18n = require('../i18n');

const MAX_ROLES = 10;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('seller-roles')
    .setDescription('Only members with these roles can post in product rooms (none set = anyone)')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((c) => c.setName('add').setDescription('Add a seller role')
      .addRoleOption((o) => o.setName('role').setDescription('The role').setRequired(true)))
    .addSubcommand((c) => c.setName('remove').setDescription('Remove a seller role')
      .addRoleOption((o) => o.setName('role').setDescription('The role').setRequired(true)))
    .addSubcommand((c) => c.setName('list').setDescription('Show the seller roles')),

  async execute(i) {
    const t = await i18n.forGuild(i.guild.id);
    const s = await db.getSettings(i.guild.id);
    const roles = new Set(s.seller_roles ?? []);
    const sub = i.options.getSubcommand();

    if (sub === 'list') {
      return ui.say(i, 'info', roles.size ? t('seller_roles.list', { roles: [...roles].map((id) => `<@&${id}>`).join(' ') }) : t('seller_roles.none'));
    }
    const role = i.options.getRole('role', true);
    if (sub === 'add') {
      if (role.id === i.guild.id) return ui.say(i, 'err', t('seller_roles.noeveryone'));
      if (!roles.has(role.id) && roles.size >= MAX_ROLES) return ui.say(i, 'err', t('seller_roles.max'));
      roles.add(role.id);
    } else if (!roles.delete(role.id)) {
      return ui.say(i, 'warn', t('seller_roles.notin'));
    }
    await db.setSetting(i.guild.id, 'seller_roles', [...roles]);
    await log(i.guild, 'settings', 'brand', `## ${E.settings} ${t('seller_roles.title')}`, `${sub === 'add' ? t('seller_roles.ladd') : t('seller_roles.lrem')} <@&${role.id}>\n${t('seller_roles.by')} <@${i.user.id}>`);
    return ui.say(i, 'ok', t(sub === 'add' ? 'seller_roles.added' : 'seller_roles.removed', { role: `<@&${role.id}>` }));
  },
};
