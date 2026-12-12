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
  messages: {},            // custom texts edited with /message
  // logs: one channel per category (falls back to logs_channel_id)
  log_channels: {},        // { posts, reports, warnings, settings, tickets, transcripts }
  // warnings / reports
  warn_max: 3,
  warn_days: 30,
  warn_action: 'timeout',  // timeout | remove_role | none
  warn_timeout_minutes: 1440,
  warn_remove_role_id: null,
  warn_roles: [],          // roles allowed to warn (Administrators always can)
  report_cooldown: 60,     // seconds between reports from the same member
  language: 'en',          // server language: en | ar (set with /language)
};

module.exports = { SETTING_DEFAULTS };
