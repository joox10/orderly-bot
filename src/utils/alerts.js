// DMs the bot owner when an operation fails because the bot lacks a permission.
// No separate "check permissions" command: the alert fires from the real operation that failed.
const ui = require('./ui');
const { E } = require('../emojis');
const opsLog = require('./opsLog');

const PERMISSION_ERRORS = new Set([50013, 50001]); // Missing Permissions, Missing Access
const THROTTLE_MS = 30 * 60 * 1000;                 // same problem -> at most one DM per 30 minutes
const sent = new Map();
let clientRef = null;

const init = (client) => { clientRef = client; };

async function getOwnerId(client) {
  if (process.env.OWNER_ID) return process.env.OWNER_ID;
  const app = await client.application.fetch();
  const owner = app.owner;
  return owner?.ownerId ?? owner?.id ?? null; // Team has ownerId, User has id
}

/**
 * Report a failed operation. Only permission-type errors are sent to the owner; other errors
 * are just logged to the console.
 *
 * @param {object} p
 * @param {import('discord.js').Guild} p.guild
 * @param {import('discord.js').GuildBasedChannel|null} [p.channel]
 * @param {string} p.permission  human name of the missing permission, e.g. "Manage Messages"
 * @param {string} p.action      what the bot was trying to do (Arabic, short)
 * @param {Error}  p.error
 */
async function reportFailure({ guild, channel = null, permission, action, error }) {
  console.error(`[${action}] ${guild?.name ?? '?'}:`, error?.message ?? error);
  if (!clientRef || !guild || !PERMISSION_ERRORS.has(error?.code)) return false;

  const key = `${guild.id}:${channel?.id ?? '-'}:${permission}`;
  if (Date.now() - (sent.get(key) ?? 0) < THROTTLE_MS) return false;
  sent.set(key, Date.now());
  opsLog.post('warn', '⚠️ Missing permission', [
    `**Server:** ${guild.name} (\`${guild.id}\`)`,
    `**Channel:** ${channel ? `#${channel.name} (\`${channel.id}\`)` : '—'}`,
    `**Permission:** \`${permission}\``,
    `**Action:** ${action}`,
    `**Error:** ${error.message} (code ${error.code})`,
  ]);

  try {
    const ownerId = await getOwnerId(clientRef);
    if (!ownerId) return false;
    const owner = await clientRef.users.fetch(ownerId);
    await owner.send({
      components: [
        ui.box(ui.COLORS.err,
          `## ${E.warn} Orderly is missing a permission`,
          [
            `**Server:** ${guild.name} (\`${guild.id}\`)`,
            `**Channel:** ${channel ? `#${channel.name} (\`${channel.id}\`)` : '—'}`,
            `**Missing permission:** \`${permission}\``,
            `**Failed action:** ${action}`,
            `**Error:** ${error.message} (code ${error.code})`,
          ].join('\n'),
          '---',
          '-# Fix: give the bot this permission in the channel/category, or move its role above the roles it must manage. The same alert is sent at most once every 30 minutes.'),
      ],
      flags: ui.V2,
      allowedMentions: { parse: [] },
    });
    return true;
  } catch (e) {
    console.error('[alerts] could not DM the bot owner:', e.message);
    return false;
  }
}

module.exports = { init, reportFailure };
