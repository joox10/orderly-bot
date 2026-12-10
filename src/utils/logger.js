// Categorised logs. Every line is stored in MongoDB and sent to the channel set for its category
// (/set-logs type:...), falling back to the server's default log channel.
const { AttachmentBuilder } = require('discord.js');
const db = require('../db');
const ui = require('./ui');
const alerts = require('./alerts');
const i18n = require('../i18n');

// Internal (English) names, used for owner alerts; members see categoryLabel(lang, key).
const CATEGORIES = {
  posts: 'Posts and copies log',
  reports: 'Reports log',
  warnings: 'Warnings log',
  settings: 'Settings and rooms log',
  tickets: 'Tickets log',
  transcripts: 'Transcripts log',
};

/** Category name in `lang` (keys log.cat.<category>). */
const categoryLabel = (lang, category) => (CATEGORIES[category] ? i18n.tr(lang, `log.cat.${category}`) : category);

async function channelFor(guild, category) {
  const s = await db.getSettings(guild.id);
  const id = s.log_channels?.[category] || s.logs_channel_id;
  if (!id) return null;
  const ch = await guild.channels.fetch(id).catch(() => null);
  return ch?.isTextBased() ? ch : null;
}

async function trySend(guild, channel, payload, action) {
  try {
    await channel.send(payload);
  } catch (e) {
    await alerts.reportFailure({ guild, channel, permission: 'Send Messages / View Channel / Attach Files', action, error: e });
  }
}

/** log(guild, 'warnings', 'warn', '## title', 'body', ...) */
async function log(guild, category, color, ...lines) {
  db.addLog(guild.id, category, lines.filter((l) => l !== '---').join('\n')).catch((e) => console.error('[log:db]', e.message));
  const ch = await channelFor(guild, category);
  if (!ch) return;
  await trySend(guild, ch, {
    components: [ui.box(ui.COLORS[color] ?? ui.COLORS.brand, ...lines)],
    flags: ui.V2,
    allowedMentions: { parse: [] },
  }, `Sending to the ${CATEGORIES[category] ?? 'log'}`);
}

async function logFile(guild, category, content, { buffer, name }) {
  const ch = await channelFor(guild, category);
  if (!ch) return;
  await trySend(guild, ch, { content, files: [new AttachmentBuilder(buffer, { name })], allowedMentions: { parse: [] } },
    `Sending a file to the ${CATEGORIES[category] ?? 'log'}`);
}

module.exports = { CATEGORIES, categoryLabel, log, logFile };
