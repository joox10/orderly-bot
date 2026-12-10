// Operational log for the bot owner: errors, restarts, servers joined/left.
// Posts to the channel in OPS_LOG_CHANNEL_ID (the developer's own server). Never throws.
const ui = require('./ui');

const THROTTLE_MS = 5 * 60 * 1000; // the same problem is posted at most once every 5 minutes
const seen = new Map();
let clientRef = null;

const init = (client) => { clientRef = client; };

/** Removes secrets and shortens text before it is posted. */
function clean(s, max = 900) {
  let out = String(s ?? '');
  for (const secret of [process.env.DISCORD_TOKEN, process.env.MONGODB_URI]) {
    if (secret) out = out.split(secret).join('[hidden]');
  }
  out = out.replace(/mongodb(\+srv)?:\/\/[^\s'"]+/gi, 'mongodb://[hidden]');
  return out.length > max ? `${out.slice(0, max)}…` : out;
}

/**
 * @param {'ok'|'warn'|'err'|'brand'} color
 * @param {string} title   markdown heading text
 * @param {string[]} lines body lines
 * @param {string} [key]   throttle key (omit to always post)
 */
async function post(color, title, lines = [], key = null) {
  try {
    const channelId = process.env.OPS_LOG_CHANNEL_ID;
    if (!clientRef || !channelId) return false;
    if (key) {
      if (Date.now() - (seen.get(key) ?? 0) < THROTTLE_MS) return false;
      seen.set(key, Date.now());
      if (seen.size > 500) seen.clear();
    }
    const channel = await clientRef.channels.fetch(channelId).catch(() => null);
    if (!channel?.isTextBased?.()) return false;
    await channel.send({
      components: [ui.box(ui.COLORS[color] ?? ui.COLORS.brand, `## ${title}`, clean(lines.join('\n'), 3500), `-# <t:${Math.floor(Date.now() / 1000)}:F>`)],
      flags: ui.V2,
      allowedMentions: { parse: [] },
    });
    return true;
  } catch (e) {
    console.error('[opsLog]', e.message);
    return false;
  }
}

/** An error with context (command, server, user). */
const error = (where, err, ctx = {}) => post('err', `❌ Error — ${where}`, [
  ...Object.entries(ctx).filter(([, v]) => v != null).map(([k, v]) => `**${k}:** ${clean(v, 200)}`),
  `\`\`\`\n${clean(err?.stack ?? err?.message ?? err, 900)}\n\`\`\``,
], `${where}:${err?.message ?? err}`);

module.exports = { init, post, error, clean };
