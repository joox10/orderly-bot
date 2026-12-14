// Plans and limits. A server is Premium while it has a non-expired row in the `premium` collection
// (granted by the bot owner with /premium grant). Everything else is the Free plan.
const db = require('./db');

const PLANS = {
  free: { rooms: 3, ticketCap: 1, transcriptDays: 30, formQuestions: 2, paymentMenu: false, customColor: false, cardThemes: false, verified: false, coupons: false },
  premium: { rooms: 30, ticketCap: 10, transcriptDays: null, formQuestions: 5, paymentMenu: true, customColor: true, cardThemes: true, verified: true, coupons: true }, // null = no limit
};

/** @returns {Promise<{tier:'free'|'premium', premium:boolean, expires_at:number|null, rooms:number, ticketCap:number, transcriptDays:number|null}>} */
async function getPlan(guildId) {
  const row = await db.getPremium(guildId);
  const active = !!row && (row.expires_at == null || row.expires_at > Date.now());
  const tier = active ? 'premium' : 'free';
  return { tier, premium: active, expires_at: active ? (row.expires_at ?? null) : null, ...PLANS[tier] };
}

const isPremium = async (guildId) => (await getPlan(guildId)).premium;

/** Open tickets one member may have at the same time: the server setting, capped by the plan. */
async function ticketLimit(guildId, settings) {
  const plan = await getPlan(guildId);
  return Math.min(settings.ticket_limit, plan.ticketCap);
}

const DEFAULT_BRAND = 0x5865f2;
/** Accent colour of customer-facing panels: the server's own colour on Premium, Orderly's blue otherwise. */
async function brandColor(guildId, settings) {
  if (settings.brand_color == null) return DEFAULT_BRAND;
  return (await getPlan(guildId)).customColor ? settings.brand_color : DEFAULT_BRAND;
}

// ---------- who may grant Premium ----------
// OWNER_ID from the environment, plus the owner (or every team member) of the Discord application.
let ownersCache = null;
async function ownerIds(client) {
  if (ownersCache) return ownersCache;
  const ids = new Set();
  if (process.env.OWNER_ID) ids.add(process.env.OWNER_ID);
  try {
    const app = await client.application.fetch();
    const o = app.owner;
    if (o?.members) for (const id of o.members.keys()) ids.add(id);
    if (o?.ownerId) ids.add(o.ownerId);
    else if (o?.id) ids.add(o.id);
  } catch { /* keep what we have; try again next time */ }
  if (ids.size) ownersCache = ids;
  return ids;
}
const isBotOwner = async (client, userId) => (await ownerIds(client)).has(userId);

module.exports = { PLANS, DEFAULT_BRAND, getPlan, isPremium, ticketLimit, brandColor, isBotOwner };
