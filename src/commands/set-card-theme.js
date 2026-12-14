const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');
const premium = require('../premium');
const { THEME_NAMES } = require('../utils/card');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('set-card-theme')
    .setDescription('Premium: change the look of the /seller card')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addStringOption((o) => o.setName('theme').setDescription('Card look').setRequired(true)
      .addChoices(...[...THEME_NAMES, 'brand'].map((n) => ({ name: n[0].toUpperCase() + n.slice(1), value: n })))),

  async execute(i) {
    await i.deferReply({ flags: ui.EPH });
    const t = await i18n.forGuild(i.guild.id);
    if (!(await premium.getPlan(i.guild.id)).cardThemes) return ui.say(i, 'warn', t('premium.feature_locked'));
    const theme = i.options.getString('theme', true);
    await db.setSetting(i.guild.id, 'card_theme', theme);
    return ui.say(i, 'ok', t('theme.saved', { name: theme === 'brand' ? t('theme.brand') : theme }));
  },
};
