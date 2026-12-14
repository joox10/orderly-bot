const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');
const premium = require('../premium');

const MAX = 50;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('verify')
    .setDescription('Premium: give trusted sellers a Verified badge on their seller card')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((s) => s.setName('add').setDescription('Verify a seller')
      .addUserOption((o) => o.setName('user').setDescription('The seller').setRequired(true)))
    .addSubcommand((s) => s.setName('remove').setDescription('Remove the badge')
      .addUserOption((o) => o.setName('user').setDescription('The seller').setRequired(true)))
    .addSubcommand((s) => s.setName('list').setDescription('Show verified sellers')),

  async execute(i) {
    await i.deferReply({ flags: ui.EPH });
    const settings = await db.getSettings(i.guild.id);
    const t = i18n.forLang(settings.language);
    if (!(await premium.getPlan(i.guild.id)).verified) return ui.say(i, 'warn', t('premium.feature_locked'));
    const list = settings.verified_sellers ?? [];
    const sub = i.options.getSubcommand();

    if (sub === 'list') return ui.say(i, 'info', list.length ? t('verify.list', { list: list.map((id) => `<@${id}>`).join(' ') }) : t('verify.none'));

    const user = i.options.getUser('user', true);
    if (sub === 'add') {
      if (user.bot) return ui.say(i, 'err', t('verify.bot'));
      if (list.includes(user.id)) return ui.say(i, 'warn', t('verify.exists', { user: user.id }));
      if (list.length >= MAX) return ui.say(i, 'err', t('verify.max', { max: MAX }));
      await db.setSetting(i.guild.id, 'verified_sellers', [...list, user.id]);
      return ui.say(i, 'ok', t('verify.added', { user: user.id }));
    }
    if (!list.includes(user.id)) return ui.say(i, 'warn', t('verify.missing', { user: user.id }));
    await db.setSetting(i.guild.id, 'verified_sellers', list.filter((id) => id !== user.id));
    return ui.say(i, 'ok', t('verify.removed', { user: user.id }));
  },
};
