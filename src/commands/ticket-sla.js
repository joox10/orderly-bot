const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');
const premium = require('../premium');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ticket-sla')
    .setDescription('Premium: remind support when a ticket stays unclaimed (0 = off)')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addIntegerOption((o) => o.setName('hours').setDescription('Hours a ticket may wait for someone to claim it').setMinValue(0).setMaxValue(72).setRequired(true)),

  async execute(i) {
    await i.deferReply({ flags: ui.EPH });
    const t = await i18n.forGuild(i.guild.id);
    if (!(await premium.getPlan(i.guild.id)).premium) return ui.say(i, 'warn', t('premium.feature_locked'));
    const hours = i.options.getInteger('hours', true);
    await db.setSetting(i.guild.id, 'sla_hours', hours);
    return ui.say(i, 'ok', hours ? t('sla.saved', { hours }) : t('sla.off'));
  },
};
