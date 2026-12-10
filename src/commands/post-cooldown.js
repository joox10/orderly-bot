const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('post-cooldown')
    .setDescription('Required wait between two posts by the same member in product rooms (0 = off)')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addIntegerOption((o) => o.setName('seconds').setDescription('In seconds (0 - 86400)').setMinValue(0).setMaxValue(86400).setRequired(true)),

  async execute(i) {
    const t = await i18n.forGuild(i.guild.id);
    const s = i.options.getInteger('seconds', true);
    await db.setSetting(i.guild.id, 'post_cooldown', s);
    return ui.say(i, 'ok', s ? t('cfg.cooldown.set', { seconds: s }) : t('cfg.cooldown.off'));
  },
};
