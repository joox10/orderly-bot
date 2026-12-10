const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('set-support')
    .setDescription('Set the support role (the only role that can use the support menu inside tickets)')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addRoleOption((o) => o.setName('role').setDescription('Support role').setRequired(true)),

  async execute(i) {
    const t = await i18n.forGuild(i.guild.id);
    const role = i.options.getRole('role', true);
    if (role.id === i.guild.id) return ui.say(i, 'err', t('cfg.support.err_everyone'));
    await db.setSetting(i.guild.id, 'support_role_id', role.id);
    return ui.say(i, 'ok', t('cfg.support.set', { id: role.id }));
  },
};
