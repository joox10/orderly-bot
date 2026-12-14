const { SlashCommandBuilder, InteractionContextType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');
const premium = require('../premium');

const COOLDOWN_MS = 24 * 3600 * 1000;

module.exports = {
  COOLDOWN_MS,
  data: new SlashCommandBuilder()
    .setName('rep')
    .setDescription('Give a seller a +rep with a short comment')
    .setContexts(InteractionContextType.Guild)
    .addUserOption((o) => o.setName('seller').setDescription('Who you are vouching for').setRequired(true))
    .addStringOption((o) => o.setName('comment').setDescription('What was good about it').setMinLength(3).setMaxLength(200).setRequired(true)),

  async execute(i) {
    await i.deferReply({ flags: ui.EPH });
    const settings = await db.getSettings(i.guild.id);
    const t = i18n.forLang(settings.language);
    const seller = i.options.getUser('seller', true);
    if (seller.bot) return ui.say(i, 'err', t('rep.bot'));
    if (seller.id === i.user.id) return ui.say(i, 'err', t('rep.self'));

    const last = await db.lastRepAt(i.guild.id, seller.id, i.user.id);
    const wait = last + COOLDOWN_MS - Date.now();
    if (wait > 0) return ui.say(i, 'warn', t('rep.cooldown', { ts: Math.ceil((last + COOLDOWN_MS) / 1000) }));

    const text = i.options.getString('comment', true).trim();
    await db.addRep(i.guild.id, seller.id, i.user.id, text);
    const total = await db.repCount(i.guild.id, seller.id);

    if (settings.rep_channel_id) {
      const ch = await i.guild.channels.fetch(settings.rep_channel_id).catch(() => null);
      await ch?.send({
        components: [ui.box(await premium.brandColor(i.guild.id, settings),
          `## ➕ ${t('rep.title', { n: total })}`, t('rep.line', { giver: i.user.id, seller: seller.id }), `> ${ui.safe(text)}`)],
        flags: ui.V2, allowedMentions: { parse: [] },
      }).catch(() => {});
    }
    return ui.say(i, 'ok', t('rep.done', { seller: seller.id, n: total }));
  },
};
