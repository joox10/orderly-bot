// Auto-close (/auto-close): warns the customer shortly before, then closes tickets with no activity.
const db = require('../db');
const ui = require('../utils/ui');
const { E } = require('../emojis');
const i18n = require('../i18n');
const { closeTicket } = require('./tickets');
const { sweepExpired } = require('./warnings');
const leaderboard = require('./leaderboard');
const { PLANS } = require('../premium');

const EVERY_MS = 10 * 60 * 1000;
const PURGE_EVERY_MS = 60 * 60 * 1000;
let lastPurge = 0;

// Free plan keeps transcripts for PLANS.free.transcriptDays; Premium servers keep them forever.
async function purgeTranscripts() {
  if (Date.now() - lastPurge < PURGE_EVERY_MS) return;
  lastPurge = Date.now();
  const cutoff = Date.now() - PLANS.free.transcriptDays * 86_400_000;
  const removed = await db.purgeTranscripts(cutoff, await db.activePremiumGuildIds());
  if (removed) console.log(`[transcripts] removed ${removed} older than ${PLANS.free.transcriptDays} days (Free plan)`);
}

async function remind(client, ticket) {
  await db.markReminded(ticket.id); // mark first so a slow send can't cause a double reminder
  const channel = await client.channels.fetch(ticket.channel_id).catch(() => null);
  if (!channel) return;
  const t = await i18n.forGuild(ticket.guild_id);
  await channel
    .send({
      components: [
        ui.box(ui.COLORS.warn,
          `${E.wait} ${t('ticket.remind', { user: ticket.customer_id })}`),
      ],
      flags: ui.V2,
      allowedMentions: { users: [ticket.customer_id] },
    })
    .catch(() => {});
}

// Premium: tell support when a ticket has waited for an owner longer than the server's SLA.
async function slaReminders(client) {
  const premiumIds = await db.activePremiumGuildIds();
  for (const tk of await db.slaTickets(Date.now(), premiumIds)) {
    await db.markSlaNotified(tk.id); // first, so a slow send cannot cause a double reminder
    const channel = await client.channels.fetch(tk.channel_id).catch(() => null);
    if (!channel) continue;
    const t = await i18n.forGuild(tk.guild_id);
    const role = tk._settings.support_role_id;
    await channel.send({
      components: [ui.box(ui.COLORS.warn, `${E.wait} ${t('sla.reminder', { hours: tk._settings.sla_hours, role: role ? `<@&${role}>` : t('sla.support') })}`)],
      flags: ui.V2,
      allowedMentions: { roles: role ? [role] : [] },
    }).catch(() => {});
  }
}

module.exports = function startSweeper(client) {
  const run = async () => {
    try {
      await sweepExpired(client).catch((e) => console.error('[warnings:expire]', e));
      await purgeTranscripts().catch((e) => console.error('[transcripts:purge]', e));
      await leaderboard.refreshAll(client).catch((e) => console.error('[leaderboard:refresh]', e));
      await slaReminders(client).catch((e) => console.error('[sla]', e));
      const { remind: toRemind, close } = await db.staleTickets(Date.now());
      for (const tk of toRemind) await remind(client, tk).catch(console.error);
      for (const tk of close) {
        const lang = (await i18n.forGuild(tk.guild_id)).lang;
        await closeTicket(client, tk, { reason: ui.reasonLabel(lang, 'timeout'), closedBy: 'auto', key: 'timeout' }).catch(console.error);
      }
    } catch (e) {
      console.error('[sweeper]', e);
    }
  };
  setInterval(run, EVERY_MS);
  setTimeout(run, 30 * 1000);
};
module.exports.slaReminders = slaReminders;
