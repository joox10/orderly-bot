const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType } = require('discord.js');
const db = require('../db');
const premium = require('../premium');
const ui = require('../utils/ui');
const i18n = require('../i18n');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('stats')
    .setDescription('Ticket and rating statistics')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild),

  async execute(i) {
    await i.deferReply(); // the DB query can exceed Discord's 3s window
    const t = await i18n.forGuild(i.guild.id);
    const { totals, rating, topStaff, reasons } = await db.stats(i.guild.id);
    const avg = rating.n ? t('stats.rating_avg', { avg: rating.avg.toFixed(2), n: rating.n }) : t('stats.no_ratings');
    const staff = topStaff.length
      ? topStaff.map((s, idx) => `${['🥇', '🥈', '🥉'][idx]} ${t('stats.staff_line', { user: s.closed_by, count: s.c })}`).join('\n')
      : '—';
    const why = reasons.length ? reasons.map((r) => `• ${r.close_reason} — ${r.c}`).join('\n') : '—';

    return ui.sayPublic(i, await premium.brandColor(i.guild.id, await db.getSettings(i.guild.id)),
      `## 📊 ${t('stats.title')}`,
      t('stats.totals', { total: totals.total, open: totals.open, closed: totals.closed, avg }),
      '---',
      `${t('stats.staff_title')}\n${staff}`,
      '---',
      `${t('stats.reasons_title')}\n${why}`);
  },
};
