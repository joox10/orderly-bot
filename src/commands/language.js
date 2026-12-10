const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');
const { E } = require('../emojis');
const { log } = require('../utils/logger');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('language')
    .setDescription('Set the bot language for this server (English / Arabic)')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addStringOption((o) => o.setName('language').setDescription('Language')
      .addChoices({ name: 'English', value: 'en' }, { name: 'العربية (Arabic)', value: 'ar' })),

  async execute(i) {
    const current = await i18n.forGuild(i.guild.id);
    const pick = i.options.getString('language');
    if (!pick) return ui.say(i, 'info', current('lang.current', { name: current(`lang.name.${current.lang}`) }));

    const t = i18n.forLang(pick);
    const name = t(`lang.name.${pick}`);
    if (pick === current.lang) return ui.say(i, 'warn', t('lang.same', { name }));
    await db.setSetting(i.guild.id, 'language', pick);
    await log(i.guild, 'settings', 'brand', `## ${E.shield} ${t('lang.title')}`, t('lang.log', { name, user: i.user.id }));
    return ui.say(i, 'ok', t('lang.set', { name }));
  },
};
