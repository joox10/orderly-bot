// Premium: a record of who changed what in the server's configuration.
// Every successful run of a settings command is stored with its options; /audit reads it back.
const db = require('../db');
const premium = require('./../premium');

/** Commands that change configuration, and the subcommands that only read. */
const AUDITED = new Set([
  'auto-close', 'banned-words', 'blacklist', 'language', 'message', 'post-cooldown', 'remove-room', 'set-color', 'set-card-theme', 'set-rep', 'verify', 'coupon',
  'reply', 'set-leaderboard', 'set-line', 'ticket-sla', 'set-logs', 'set-ratings', 'set-support', 'setup-room', 'ticket-limit',
  'seller-roles', 'warn-roles', 'warn-settings', 'welcome-image', 'whitelist',
]);
const READ_ONLY_SUBS = new Set(['list', 'check', 'test', 'show', 'status', 'view', 'send', 'apply']);
/** Commands that open a form: they are recorded when the form is submitted instead. */
const FORM_COMMANDS = { setform_modal: 'set-form', setpay_modal: 'set-payments' };

const clip = (s, n = 80) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s));

function flatten(options = []) {
  const out = [];
  for (const o of options) {
    if (o.options) { out.push(...flatten(o.options)); continue; }
    if (o.value === undefined) continue;
    let v = o.value;
    if (o.type === 6) v = `<@${v}>`;              // user
    else if (o.type === 7) v = `<#${v}>`;         // channel
    else if (o.type === 8) v = `<@&${v}>`;        // role
    else if (o.type === 11) v = o.attachment?.name ?? 'file'; // attachment
    out.push(`${o.name}: ${clip(v)}`);
  }
  return out;
}

async function record(i, command, detail) {
  try {
    if (!i.guild || !(await premium.isPremium(i.guild.id))) return;
    await db.addAudit({ guild_id: i.guild.id, user_id: i.user.id, command, detail: clip(detail, 300) });
  } catch (e) {
    console.error('[audit]', e.message); // the audit log must never break the command itself
  }
}

/** After a slash command ran without throwing. */
async function afterCommand(i) {
  if (!AUDITED.has(i.commandName)) return;
  const sub = i.options.getSubcommand(false);
  if (sub && READ_ONLY_SUBS.has(sub)) return;
  await record(i, `/${i.commandName}${sub ? ` ${sub}` : ''}`, flatten(i.options.data).join(' · '));
}

/** After a settings form was submitted. */
async function afterModal(i) {
  const command = FORM_COMMANDS[i.customId];
  if (command) await record(i, `/${command}`, '');
}

module.exports = { afterCommand, afterModal, AUDITED, FORM_COMMANDS, flatten };
