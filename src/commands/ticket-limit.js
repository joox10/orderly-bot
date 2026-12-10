const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');
const premium = require('../premium');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ticket-limit')
    .setDescription('Maximum open tickets per customer at the same time')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addIntegerOption((o) => o.setName('amount').setDescription('Amount (1 - 10)').setMinValue(1).setMaxValue(10).setRequired(true)),

  async execute(i) {
    const t = await i18n.forGuild(i.guild.id);
    const amount = i.options.getInteger('amount', true);
    await db.setSetting(i.guild.id, 'ticket_limit', amount);
    const plan = await premium.getPlan(i.guild.id);
    const note = amount > plan.ticketCap ? `\n${t('premium.ticket_cap_note', { cap: plan.ticketCap })}` : '';
    return ui.say(i, 'ok', t('cfg.limit.set', { amount }) + note);
  },
};
