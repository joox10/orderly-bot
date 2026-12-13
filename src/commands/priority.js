const { SlashCommandBuilder, InteractionContextType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const { isSupport } = require('../utils/perms');
const i18n = require('../i18n');
const premium = require('../premium');

const LEVELS = { normal: { emoji: '🟢', prefix: '' }, high: { emoji: '🟠', prefix: '🟠' }, urgent: { emoji: '🔴', prefix: '🔴' } };

/** Channel name with the priority emoji in front (any previous one removed); null when nothing changes. */
function renamed(name, level) {
  const base = name.replace(/^(?:🟠|🔴)[-\s]*/u, '');
  const next = LEVELS[level].prefix ? `${LEVELS[level].prefix}-${base}` : base;
  return next === name ? null : next.slice(0, 100);
}

module.exports = {
  renamed,
  data: new SlashCommandBuilder()
    .setName('priority')
    .setDescription('Premium: mark this ticket as normal, high or urgent (support only)')
    .setContexts(InteractionContextType.Guild)
    .addStringOption((o) => o.setName('level').setDescription('How urgent is it').setRequired(true)
      .addChoices({ name: 'Normal', value: 'normal' }, { name: 'High', value: 'high' }, { name: 'Urgent', value: 'urgent' })),

  async execute(i) {
    await i.deferReply({ flags: ui.EPH });
    const settings = await db.getSettings(i.guild.id);
    const t = i18n.forLang(settings.language);
    if (!(await premium.getPlan(i.guild.id)).premium) return ui.say(i, 'warn', t('premium.feature_locked'));
    if (!isSupport(i.member, settings)) return ui.say(i, 'err', t('common.support_only'));
    const ticket = await db.getTicketByChannel(i.channelId);
    if (!ticket || ticket.status !== 'open') return ui.say(i, 'err', t('note.in_ticket_only'));

    const level = i.options.getString('level', true);
    await db.setTicketPriority(i.channelId, level);
    const label = t(`prio.${level}`);
    // renames are rate-limited by Discord; never let that block the answer
    const next = renamed(i.channel.name, level);
    if (next) await Promise.race([i.channel.setName(next), new Promise((r) => setTimeout(r, 5000))]).catch(() => {});
    await i.channel.send({
      components: [ui.box(await premium.brandColor(i.guild.id, settings), t('prio.set', { emoji: LEVELS[level].emoji, level: label, staff: `<@${i.user.id}>` }))],
      flags: ui.V2, allowedMentions: { parse: [] },
    }).catch(() => {});
    return ui.say(i, 'ok', t('prio.done', { level: label }));
  },
};
