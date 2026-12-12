const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');
const premium = require('../premium');

const BARS = '▁▂▃▄▅▆▇█';

/** One block per day (oldest first), scaled to the busiest day. */
function sparkline(perDay, days, now = Date.now()) {
  const counts = [];
  for (let n = days - 1; n >= 0; n -= 1) counts.push(perDay[new Date(now - n * 86_400_000).toISOString().slice(0, 10)] ?? 0);
  const max = Math.max(...counts, 0);
  if (!max) return counts.map(() => BARS[0]).join('');
  return counts.map((c) => (c === 0 ? BARS[0] : BARS[Math.max(1, Math.round((c / max) * (BARS.length - 1)))])).join('');
}

function duration(ms, t) {
  if (ms == null) return '—';
  const h = ms / 3_600_000;
  return h >= 24 ? t('analytics.days', { n: (h / 24).toFixed(1) }) : h >= 1 ? t('analytics.hours', { n: h.toFixed(1) }) : t('analytics.minutes', { n: Math.max(1, Math.round(ms / 60_000)) });
}

module.exports = {
  sparkline,
  data: new SlashCommandBuilder()
    .setName('analytics')
    .setDescription('Premium: ticket numbers for the last 7, 30 or 90 days')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addIntegerOption((o) => o.setName('days').setDescription('Period (default 30)').addChoices({ name: '7 days', value: 7 }, { name: '30 days', value: 30 }, { name: '90 days', value: 90 })),

  async execute(i) {
    await i.deferReply({ flags: ui.EPH });
    const t = await i18n.forGuild(i.guild.id);
    if (!(await premium.getPlan(i.guild.id)).premium) return ui.say(i, 'warn', t('premium.feature_locked'));

    const days = i.options.getInteger('days') ?? 30;
    const a = await db.analytics(i.guild.id, Date.now() - days * 86_400_000);
    const settings = await db.getSettings(i.guild.id);
    const rate = a.closed ? Math.round((a.completed / a.closed) * 100) : null;
    const hour = a.busiestHour == null ? '—' : `${String(a.busiestHour).padStart(2, '0')}:00 UTC`;

    return i.editReply({
      components: [ui.box(await premium.brandColor(i.guild.id, settings),
        `## 📈 ${t('analytics.title', { days })}`,
        t('analytics.totals', { opened: a.opened, orders: a.orders, support: a.support, open: a.open, closed: a.closed }),
        t('analytics.quality', {
          rate: rate == null ? '—' : `${rate}%`,
          avg: a.rating.avg == null ? '—' : `${a.rating.avg.toFixed(1)} (${a.rating.n})`,
          time: duration(a.avgCloseMs, t),
          hour,
        }),
        '---',
        `${t('analytics.per_day')}\n\`${sparkline(a.perDay, Math.min(days, 30))}\``)],
      flags: ui.V2, allowedMentions: { parse: [] },
    });
  },
};
