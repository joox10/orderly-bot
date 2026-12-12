// Invite link of the bot. Pure (no dotenv/env access) so the dashboard on Cloudflare can share it.
// Permissions the bot asks for when invited (everything it needs for rooms, webhooks, tickets and warnings).
const INVITE_PERMISSIONS = String(
  (1n << 10n) |  // View Channels
  (1n << 11n) |  // Send Messages
  (1n << 13n) |  // Manage Messages
  (1n << 14n) |  // Embed Links
  (1n << 15n) |  // Attach Files
  (1n << 16n) |  // Read Message History
  (1n << 17n) |  // Mention Everyone
  (1n << 18n) |  // Use External Emojis
  (1n << 4n) |   // Manage Channels
  (1n << 28n) |  // Manage Roles
  (1n << 29n) |  // Manage Webhooks
  (1n << 40n),   // Moderate Members
);

const inviteUrl = (clientId) =>
  `https://discord.com/oauth2/authorize?client_id=${clientId}&permissions=${INVITE_PERMISSIONS}&scope=bot%20applications.commands`;

module.exports = { INVITE_PERMISSIONS, inviteUrl };
