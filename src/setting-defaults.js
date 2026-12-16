// Default values of every per-server setting. Shared by the bot (src/db.js) and the dashboard
// (which runs on Cloudflare and must not import the bot's database module).
const SETTING_DEFAULTS = {
  support_role_id: null,
  logs_channel_id: null,
  ratings_channel_id: null,
  line_file: null,
  welcome_file: null,      // optional image shown in the ticket welcome message (/welcome-image)
  ticket_limit: 3,
  auto_close_hours: 0,
  post_cooldown: 0,        // seconds between posts per member in product rooms (0 = off)
  banned_words: [],
  form_questions: [],      // questions shown in a form before an order ticket opens
  sla_hours: 0,                  // Premium: remind support when a ticket is still unclaimed after this many hours (0 = off)
  canned_replies: [],            // Premium: [{ name, text }] saved answers for /reply send
  leaderboard_channel_id: null,  // Premium: channel with the auto-updated seller leaderboard
  verified_sellers: [],          // Premium: user ids shown with a Verified badge on the seller card (max 50)
  rep_channel_id: null,    // where each new rep is announced (optional)
  leaderboard_message_id: null,
  card_theme: 'default',   // Premium: seller card look (see utils/card.js THEMES), 'brand' uses brand_color
  brand_color: null,       // Premium: accent colour (0xRRGGBB) of ticket panels, seller cards and stats
  payment_methods: [],     // Premium: options of the payment-method menu in the order form (max 10)
  messages: {},            // custom texts edited with /message
  // logs: one channel per category (falls back to logs_channel_id)
  log_channels: {},        // { posts, reports, warnings, settings, tickets, transcripts }
  // warnings / reports
  warn_max: 3,
  warn_days: 30,
  warn_action: 'timeout',  // timeout | remove_role | none
  warn_timeout_minutes: 1440,
  warn_remove_role_id: null,
  seller_roles: [],        // roles allowed to post in product rooms (empty = anyone)
  warn_roles: [],          // roles allowed to warn (Administrators always can)
  report_cooldown: 60,     // seconds between reports from the same member
  language: 'en',          // server language: en | ar (set with /language)
};

module.exports = { SETTING_DEFAULTS };
