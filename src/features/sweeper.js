// Auto-close (/auto-close): warns the customer shortly before, then closes tickets with no activity.
const db = require('../db');
const ui = require('../utils/ui');
const { E } = require('../emojis');
const i18n = require('../i18n');
const { closeTicket } = require('./tickets');
const { sweepExpired } = require('./warnings');

const EVERY_MS = 10 * 60 * 1000;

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

module.exports = function startSweeper(client) {
  const run = async () => {
    try {
      await sweepExpired(client).catch((e) => console.error('[warnings:expire]', e));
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
