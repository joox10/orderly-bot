// Premium: a seller leaderboard message that Orderly keeps up to date in one channel.
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');
const premium = require('../premium');
const { E } = require('../emojis');

const DAYS = 30;
const MEDALS = ['🥇', '🥈', '🥉'];
const EVERY_MS = 60 * 60 * 1000;
let lastRun = 0;

function render(t, rows, accent) {
  const lines = rows.length
    ? rows.map((r, idx) => {
      const rank = MEDALS[idx] ?? `**${idx + 1}.**`;
      const rating = r.avg != null ? ` · ${ui.stars(Math.round(r.avg))} ${r.avg.toFixed(1)} (${r.n})` : '';
      return `${rank} <@${r.user_id}> — ${t('leaderboard.line', { done: r.completed, orders: r.orders })}${rating}`;
    }).join('\n')
    : t('leaderboard.empty');
  return {
    components: [ui.box(accent,
      `## ${E.seller} ${t('leaderboard.title', { days: DAYS })}`,
      lines,
      '---',
      `-# ${t('leaderboard.updated')} <t:${Math.floor(Date.now() / 1000)}:R>`)],
    flags: ui.V2,
    allowedMentions: { parse: [] },
  };
}

/** Posts or edits the leaderboard of one server. Returns true when a message is in place. */
async function refresh(client, guildId) {
  const settings = await db.getSettings(guildId);
  if (!settings.leaderboard_channel_id) return false;
  const channel = await client.channels.fetch(settings.leaderboard_channel_id).catch(() => null);
  if (!channel?.isTextBased()) return false;

  const t = await i18n.forGuild(guildId);
  const rows = await db.topSellers(guildId, Date.now() - DAYS * 86_400_000, 10);
  const payload = render(t, rows, await premium.brandColor(guildId, settings));

  const existing = settings.leaderboard_message_id ? await channel.messages.fetch(settings.leaderboard_message_id).catch(() => null) : null;
  if (existing?.editable) { await existing.edit(payload); return true; }
  const sent = await channel.send(payload);
  await db.setSetting(guildId, 'leaderboard_message_id', sent.id);
  return true;
}

/** Hourly: refresh every Premium server that has a leaderboard channel. */
async function refreshAll(client) {
  if (Date.now() - lastRun < EVERY_MS) return;
  lastRun = Date.now();
  const premiumIds = new Set(await db.activePremiumGuildIds());
  for (const gid of await db.leaderboardGuilds()) {
    if (!premiumIds.has(gid)) continue;
    await refresh(client, gid).catch((e) => console.error('[leaderboard]', gid, e.message));
  }
}

module.exports = { render, refresh, refreshAll, DAYS };
