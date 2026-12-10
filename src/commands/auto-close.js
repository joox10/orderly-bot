const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('auto-close')
    .setDescription('Automatically close idle tickets after a number of hours (0 = off)')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addIntegerOption((o) => o.setName('hours').setDescription('Hours without any message (0 to turn the feature off)')
      .setMinValue(0).setMaxValue(720).setRequired(true)),

  async execute(i) {
    const t = await i18n.forGuild(i.guild.id);
    const hours = i.options.getInteger('hours', true);
    await db.setSetting(i.guild.id, 'auto_close_hours', hours);
    return ui.say(i, 'ok', hours
      ? t('cfg.autoclose.set', { hours })
      : t('cfg.autoclose.off'));
  },
};
