const { PermissionFlagsBits: P } = require('discord.js');

const isAdmin = (member) => !!member?.permissions?.has(P.Administrator);

/** Support staff = the configured support role, or any Administrator. */
const isSupport = (member, settings) =>
  isAdmin(member) || (!!settings.support_role_id && member.roles.cache.has(settings.support_role_id));

/** `group` is wl.bypass or wl.mention from db.getWhitelist(): { roles:Set, users:Set }. */
const inGroup = (member, group) =>
  !!member && (group.users.has(member.id) || [...group.roles].some((id) => member.roles.cache.has(id)));

/** Whitelisted "no delete": posts are ignored by the bot. Admins are NOT exempt automatically. */
const canBypass = (member, wl) => inGroup(member, wl.bypass);

/** Whitelisted "mention": may mention roles / members in product rooms. */
const canMention = (member, wl) => inGroup(member, wl.mention);

module.exports = { isAdmin, isSupport, canBypass, canMention };
