const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType, MessageFlags } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');
const premium = require('../premium');
const { matcher } = require('../utils/textmatch');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('banned-words')
    .setDescription('Banned words in product rooms (the post is deleted). Premium also catches disguised spellings')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((c) => c.setName('add').setDescription('Add a word')
      .addStringOption((o) => o.setName('word').setDescription('The word').setMaxLength(50).setRequired(true)))
    .addSubcommand((c) => c.setName('remove').setDescription('Remove a word')
      .addStringOption((o) => o.setName('word').setDescription('The word').setMaxLength(50).setRequired(true)))
    .addSubcommand((c) => c.setName('list').setDescription('Show the words'))
    .addSubcommand((c) => c.setName('test').setDescription('Check whether a text would be caught')
      .addStringOption((o) => o.setName('text').setDescription('The text to check').setMaxLength(300).setRequired(true))),

  async execute(i) {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const t = await i18n.forGuild(i.guild.id);
    const words = (await db.getSettings(i.guild.id)).banned_words ?? [];
    const sub = i.options.getSubcommand();
    if (sub === 'list') return ui.say(i, 'info', words.length ? words.map((w) => `||${w}||`).join(t('cfg.words.sep')) : t('cfg.words.empty'));

    if (sub === 'test') {
      const smart = await premium.isPremium(i.guild.id);
      const text = i.options.getString('text', true);
      const norm = (s) => String(s).toLowerCase().replace(/[ً-ٰٟـ]/g, '').replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
      const found = smart ? matcher(words)(text) : words.find((w) => w && norm(text).includes(norm(w)));
      const note = smart ? '' : `\n${t('cfg.words.test_basic')}`;
      return ui.say(i, found ? 'warn' : 'ok', (found ? t('cfg.words.test_hit', { word: found }) : t('cfg.words.test_miss')) + note);
    }

    const word = i.options.getString('word', true).trim().toLowerCase();
    if (sub === 'add') {
      if (words.includes(word)) return ui.say(i, 'warn', t('cfg.words.exists'));
      if (words.length >= 100) return ui.say(i, 'err', t('cfg.words.max'));
      await db.setSetting(i.guild.id, 'banned_words', [...words, word]);
      return ui.say(i, 'ok', t('cfg.words.added'));
    }
    if (!words.includes(word)) return ui.say(i, 'warn', t('cfg.words.missing'));
    await db.setSetting(i.guild.id, 'banned_words', words.filter((w) => w !== word));
    return ui.say(i, 'ok', t('cfg.words.removed'));
  },
};
