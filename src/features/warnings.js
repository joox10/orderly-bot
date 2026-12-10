// "Warn" button: members send a report, authorised staff issue an official warning.
// Also: the warning engine (expiry, thresholds) used by /warn and the sweeper.
const {
  PermissionFlagsBits: P, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder, MessageFlags,
} = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const { E } = require('../emojis');
const { log } = require('../utils/logger');
const alerts = require('../utils/alerts');
const i18n = require('../i18n');

const DAY = 86400000;
const MAX_REPORTS_PER_HOUR = 5;
const MAX_TIMEOUT_MIN = 40320; // Discord limit: 28 days

/** Administrator or one of the roles added with /warn-roles. */
const canWarn = (member, settings) =>
  !!member && (member.permissions.has(P.Administrator) || (settings.warn_roles ?? []).some((id) => member.roles.cache.has(id)));

const fmtDate = (ms) => `<t:${Math.floor(ms / 1000)}:f>`;
const clip = (s, n) => (String(s ?? '').length > n ? `${String(s).slice(0, n - 1)}…` : String(s ?? ''));

// ---------- the button ----------
async function onWarnButton(i) {
  const t = await i18n.forGuild(i.guild.id);
  const post = await db.getPost(i.message.id);
  if (!post) return ui.say(i, 'err', t('warn.post_not_registered'));
  const settings = await db.getSettings(i.guild.id);

  if (canWarn(i.member, settings)) {
    const modal = new ModalBuilder().setCustomId(`warn_modal:${post._id}`).setTitle(t('warn.modal_title'))
      .addComponents(new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('reason').setLabel(t('warn.modal_reason')).setStyle(TextInputStyle.Paragraph)
          .setMaxLength(500).setRequired(true)));
    return i.showModal(modal);
  }
  return sendReport(i, post, settings);
}

async function sendReport(i, post, settings) {
  const t = await i18n.forGuild(i.guild.id);
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  if (post.author_id === i.user.id) return ui.say(i, 'warn', t('warn.report_own'));
  if (post.status === 'removed') return ui.say(i, 'warn', t('warn.post_removed'));

  if (await db.findReport(i.guild.id, post._id, i.user.id)) return ui.say(i, 'warn', t('warn.already_reported'));

  const cooldown = (settings.report_cooldown ?? 60) * 1000;
  const last = await db.lastReportBy(i.guild.id, i.user.id);
  if (last && Date.now() - last.created_at < cooldown) {
    const wait = Math.ceil((last.created_at + cooldown - Date.now()) / 1000);
    return ui.say(i, 'warn', t('warn.report_wait', { wait }));
  }
  if ((await db.countReportsSince(i.guild.id, i.user.id, Date.now() - 3600000)) >= MAX_REPORTS_PER_HOUR) {
    return ui.say(i, 'warn', t('warn.report_limit'));
  }

  const report = await db.createReport({
    guild_id: i.guild.id, post_id: post._id, channel_id: post.channel_id,
    author_id: post.author_id, reporter_id: i.user.id,
  });

  const url = `https://discord.com/channels/${i.guild.id}/${post.channel_id}/${post.post_message_id ?? post._id}`;
  await log(i.guild, 'reports', 'warn', `## ${E.warn} ${t('warn.report_title', { id: report.id })}`,
    [
      `${t('warn.report_author')} <@${post.author_id}> (\`${post.author_id}\`)`,
      `${t('warn.report_reporter')} <@${i.user.id}> (\`${i.user.id}\`)`,
      `${t('warn.report_channel')} <#${post.channel_id}>`,
      `${t('warn.report_post')} [${t('warn.click_here')}](${url})`,
    ].join('\n'),
    '---',
    `${t('warn.report_content')}\n${ui.safe(clip(post.content, 1200)) || '—'}`,
    `${t('warn.report_attachments')} ${post.attachment_names?.length ? post.attachment_names.join(t('warn.list_sep')) : t('warn.none')}`,
    t('warn.report_footer'));

  return ui.say(i, 'ok', t('warn.report_sent'));
}

async function onWarnModal(i) {
  const postId = i.customId.split(':')[1];
  const t = await i18n.forGuild(i.guild.id);
  const settings = await db.getSettings(i.guild.id);
  if (!canWarn(i.member, settings)) return ui.say(i, 'err', t('warn.not_authorized'));
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const post = await db.getPost(postId);
  if (!post) return ui.say(i, 'err', t('warn.post_not_found'));
  if (post.status === 'removed') return ui.say(i, 'warn', t('warn.post_removed'));
  const res = await issueWarning({
    guild: i.guild, userId: post.author_id, by: i.user.id,
    reason: i.fields.getTextInputValue('reason'), post, source: 'post',
  });
  return ui.say(i, 'ok', `${t('warn.issued', { id: res.warning.id })} ${res.dmOk ? t('warn.dm_ok') : t('warn.dm_closed')}${res.action ? `\n${res.action}` : ''}`);
}

// ---------- the engine ----------
async function removePostMessages(guild, post) {
  const t = await i18n.forGuild(guild.id);
  const channel = await guild.channels.fetch(post.channel_id).catch(() => null);
  if (!channel) return;
  const ids = [...(post.post_message_ids ?? [post._id]), post.line_message_id].filter(Boolean);
  for (const id of ids) {
    try {
      await channel.messages.delete(id);
    } catch (e) {
      if (e.code !== 10008) {
        await alerts.reportFailure({ guild, channel, permission: 'Manage Messages', action: t('warn.act_delete_post'), error: e });
      }
    }
  }
  await db.updatePost(post._id, { status: 'removed', removed_at: Date.now() });
}

/** Applies the configured action when the counted active warnings reach the limit. */
async function checkThreshold(guild, userId, settings) {
  const t = await i18n.forGuild(guild.id);
  const counted = await db.countedWarnings(guild.id, userId);
  if (counted.length < (settings.warn_max ?? 3)) return null;

  const member = await guild.members.fetch(userId).catch(() => null);
  let result;
  if (!member) {
    result = t('warn.res_not_member');
  } else if (settings.warn_action === 'remove_role') {
    const role = settings.warn_remove_role_id && guild.roles.cache.get(settings.warn_remove_role_id);
    if (!role) result = t('warn.res_no_role');
    else {
      try {
        await member.roles.remove(role, `Warnings limit reached (${counted.length})`);
        result = t('warn.res_role_removed', { role: role.name });
      } catch (e) {
        await alerts.reportFailure({ guild, permission: t('warn.perm_roles'), action: t('warn.act_remove_role'), error: e });
        result = t('warn.res_role_failed');
      }
    }
  } else {
    const minutes = Math.min(settings.warn_timeout_minutes ?? 1440, MAX_TIMEOUT_MIN);
    try {
      await member.timeout(minutes * 60000, `Warnings limit reached (${counted.length})`);
      result = t('warn.res_timeout', { minutes });
    } catch (e) {
      await alerts.reportFailure({ guild, permission: t('warn.perm_timeout'), action: t('warn.act_timeout'), error: e });
      result = t('warn.res_timeout_failed');
    }
  }
  await db.markPunished(counted.map((w) => w.id), Date.now());
  await log(guild, 'warnings', 'err', `## ${E.shield} ${t('warn.limit_title')}`,
    `${t('warn.l_member')} <@${userId}> (\`${userId}\`)\n${t('warn.limit_count')} ${counted.length}\n${t('warn.limit_action')} ${result}`);
  return result;
}

/**
 * Official warning. post: optional (deleted when given). Returns { warning, dmOk, action }.
 */
async function issueWarning({ guild, userId, by, reason, post = null, source = 'manual', days = null }) {
  const t = await i18n.forGuild(guild.id);
  const settings = await db.getSettings(guild.id);
  const keepDays = days ?? settings.warn_days ?? 30;
  const content = post?.content ?? null;
  const url = post ? `https://discord.com/channels/${guild.id}/${post.channel_id}/${post.post_message_id ?? post._id}` : null;

  if (post) await removePostMessages(guild, post);

  const warning = await db.createWarning({
    guild_id: guild.id, user_id: userId, by, reason, source,
    expires_at: Date.now() + keepDays * DAY,
    post_id: post?._id ?? null, post_url: url, content: content ? clip(content, 1000) : null,
  });

  const count = (await db.countedWarnings(guild.id, userId)).length;
  let dmOk = true;
  try {
    const user = await guild.client.users.fetch(userId);
    await user.send({
      components: [ui.box(ui.COLORS.warn,
        `## ${E.warn} ${t('warn.dm_title', { guild: guild.name })}`,
        `${t('warn.l_reason')} ${ui.safe(reason)}`,
        post ? t('warn.dm_post_deleted', { channel: `<#${post.channel_id}>` }) : '',
        '---',
        `${t('warn.dm_expires')} ${fmtDate(warning.expires_at)}\n${t('warn.dm_current')} ${count} / ${settings.warn_max ?? 3}`).setAccentColor(ui.COLORS.warn)],
      flags: ui.V2, allowedMentions: { parse: [] },
    });
  } catch {
    dmOk = false;
  }

  await log(guild, 'warnings', 'warn', `## ${E.warn} ${t('warn.log_title', { id: warning.id })}`,
    [
      `${t('warn.l_member')} <@${userId}> (\`${userId}\`)`,
      `${t('warn.l_by')} ${by === 'auto' ? t('warn.by_system') : `<@${by}>`}`,
      `${t('warn.l_reason')} ${ui.safe(reason)}`,
      `${t('warn.l_expires')} ${fmtDate(warning.expires_at)}`,
      `${t('warn.l_dm')} ${dmOk ? t('warn.dm_delivered') : t('warn.dm_failed')}`,
      url ? `${t('warn.report_post')} ${url}` : '',
    ].filter(Boolean).join('\n'),
    content ? `${t('warn.l_deleted_content')}\n${ui.safe(clip(content, 1000))}` : '');

  const action = await checkThreshold(guild, userId, await db.getSettings(guild.id));
  return { warning, dmOk, action };
}

/** Removes (cancels) a warning. */
async function removeWarning(guild, id, by) {
  const t = await i18n.forGuild(guild.id);
  const w = await db.getWarning(id);
  if (!w || w.guild_id !== guild.id) return null;
  const updated = await db.updateWarning(id, { status: 'removed', removed_at: Date.now() }, { action: 'removed', by });
  await log(guild, 'warnings', 'ok', `## ${E.ok} ${t('warn.removed_title', { id })}`, `${t('warn.l_member')} <@${w.user_id}>\n${t('warn.l_by')} <@${by}>`);
  return updated;
}

/** Edits reason and/or remaining days of a warning. */
async function editWarning(guild, id, by, { reason, days }) {
  const t = await i18n.forGuild(guild.id);
  const w = await db.getWarning(id);
  if (!w || w.guild_id !== guild.id) return null;
  const fields = {};
  const notes = [];
  if (reason) { fields.reason = reason; notes.push(t('warn.note_reason')); }
  if (days != null) {
    fields.expires_at = Date.now() + days * DAY;
    if (w.status === 'expired') { fields.status = 'active'; fields.expired_at = null; }
    notes.push(t('warn.note_days', { days }));
  }
  const updated = await db.updateWarning(id, fields, { action: 'edited', by, note: notes.join(' + ') });
  await log(guild, 'warnings', 'brand', `## ${E.settings} ${t('warn.edited_title', { id })}`, `${t('warn.l_member')} <@${w.user_id}>\n${t('warn.l_by')} <@${by}>\n${t('warn.l_changed')} ${notes.join(' + ')}`);
  return updated;
}

/** Auto-removes expired warnings; logs each one. Called from the sweeper. */
async function sweepExpired(client) {
  const due = await db.expireDueWarnings(Date.now());
  for (const w of due) {
    const guild = client.guilds.cache.get(w.guild_id);
    if (!guild) continue;
    const t = await i18n.forGuild(guild.id);
    await log(guild, 'warnings', 'ok', `## ${E.cooldown} ${t('warn.expired_title', { id: w.id })}`, `${t('warn.l_member')} <@${w.user_id}>\n${t('warn.l_orig_reason')} ${ui.safe(clip(w.reason, 300))}`);
  }
  return due.length;
}

// ---------- history view ----------
async function historyView(guild, userId) {
  const t = await i18n.forGuild(guild.id);
  const settings = await db.getSettings(guild.id);
  const [all, reports] = await Promise.all([db.listWarnings(guild.id, userId), db.listReportsAgainst(guild.id, userId)]);
  const now = Date.now();
  const active = all.filter((w) => w.status === 'active' && w.expires_at > now);
  const expired = all.filter((w) => w.status === 'expired');
  const removed = all.filter((w) => w.status === 'removed');

  const line = (w) => `**#${w.id}** — ${fmtDate(w.created_at)} — ${ui.safe(clip(w.reason, 120))}${w.status === 'active' ? ` — ${t('warn.h_expires')} ${fmtDate(w.expires_at)}${w.punished_at ? ` — ${t('warn.h_counted')}` : ''}` : ''} — ${t('warn.h_by')} ${w.by === 'auto' ? t('warn.by_system') : `<@${w.by}>`}`;
  const block = (title, rows) => `### ${title} (${rows.length})\n${rows.length ? rows.slice(-8).map(line).join('\n') : '—'}`;

  const counted = active.filter((w) => !w.punished_at).length;
  return [ui.box(ui.COLORS.brand,
    `## ${E.shield} ${t('warn.h_title', { user: `<@${userId}>` })}`,
    `${t('warn.h_counted_now')} ${counted} / ${settings.warn_max ?? 3}\n${t('warn.h_reports_against')} ${reports.length}`,
    '---',
    block(t('warn.h_active'), active),
    block(t('warn.h_expired'), expired),
    removed.length ? block(t('warn.h_removed'), removed) : t('warn.h_no_removed'),
    '---',
    `### ${t('warn.h_reports')} (${reports.length})\n${reports.length ? reports.slice(-6).map((r) => `**#${r.id}** — ${fmtDate(r.created_at)} — ${t('warn.h_from')} <@${r.reporter_id}> — <#${r.channel_id}>`).join('\n') : '—'}`,
    t('warn.h_footer'))];
}

module.exports = {
  canWarn, onWarnButton, onWarnModal, issueWarning, removeWarning, editWarning, sweepExpired, historyView, MAX_TIMEOUT_MIN,
};
