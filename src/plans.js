// Plan limits and the tier rule, kept free of any database/Discord imports so the bot and the
// dashboard (which runs on Cloudflare) use exactly the same numbers.
const PLANS = {
  free: { rooms: 3, ticketCap: 1, transcriptDays: 30, formQuestions: 2, paymentMenu: false, customColor: false, cardThemes: false, verified: false, coupons: false },
  premium: { rooms: 30, ticketCap: 10, transcriptDays: null, formQuestions: 5, paymentMenu: true, customColor: true, cardThemes: true, verified: true, coupons: true }, // null = no limit
};

/** `row` is the document from the `premium` collection (or null). */
function planFor(row, now = Date.now()) {
  const active = !!row && (row.expires_at == null || row.expires_at > now);
  const tier = active ? 'premium' : 'free';
  return { tier, premium: active, expires_at: active ? (row.expires_at ?? null) : null, ...PLANS[tier] };
}

module.exports = { PLANS, planFor };
