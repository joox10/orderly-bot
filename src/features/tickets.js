const {
  ChannelType, PermissionFlagsBits: P, MessageFlags,
  ActionRowBuilder, UserSelectMenuBuilder, ChannelSelectMenuBuilder,
  ModalBuilder, TextInputBuilder, TextInputStyle, AttachmentBuilder,
  LabelBuilder, StringSelectMenuBuilder,
} = require('discord.js');
const path = require('path');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');
const premium = require('../premium');
const { SUPPORT_URL } = require('../config');
const { E } = require('../emojis');
const { isSupport, isAdmin } = require('../utils/perms');
const { log, logFile } = require('../utils/logger');
const { buildTranscript } = require('../utils/transcript');

const { say, notice, V2, EPH } = ui;

const MEMBER_PERMS = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks];
const inflight = new Set(); // guards against double-clicks creating two tickets

const slug = (s) =>
  String(s || '').toLowerCase().replace(/[^a-z0-9؀-ۿ]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20) || 'user';

const withTimeout = (promise, ms) =>
  Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve('timeout'), ms))]);

// =====================================================================
// opening a ticket
// =====================================================================

/** Validates a click on Order Now / الدعم. Replies with the reason and returns null if it can't proceed. */
async function precheck(i, type) {
  const guild = i.guild;
  const t = await i18n.forGuild(guild.id);
  const post = await db.getPost(i.message.id);
  if (!post) { await say(i, 'err', t('ticket.post_missing')); return null; }
  const room = await db.getRoom(post.channel_id);
  if (!room) { await say(i, 'err', t('ticket.room_inactive')); return null; }

  const settings = await db.getSettings(guild.id);

  if (await db.getGlobalBan(i.user.id)) {
    await say(i, 'err', `${E.blacklist} ${t('ticket.global_banned', { url: SUPPORT_URL })}`);
    return null;
  }
  const banned = await db.getBlacklist(guild.id, i.user.id);
  if (banned) {
    await say(i, 'err', `${E.blacklist} ${t('ticket.blacklisted')}${banned.reason ? `\n${t('common.reason_line', { reason: banned.reason })}` : ''}`);
    return null;
  }
  if (type === 'order' && post.status === 'sold') { await say(i, 'warn', t('ticket.already_sold')); return null; }
  if (type === 'order' && post.author_id === i.user.id) { await say(i, 'warn', t('ticket.own_post')); return null; }

  const existing = await db.findOpenTicket(guild.id, i.user.id, post.message_id, type);
  if (existing) { await say(i, 'warn', t('ticket.existing', { channel: existing.channel_id })); return null; }
  const limit = await premium.ticketLimit(guild.id, settings);
  if ((await db.countOpenByUser(guild.id, i.user.id)) >= limit) {
    await say(i, 'warn', t('ticket.limit_reached', { limit }));
    return null;
  }
  return { post, room, settings };
}

/** What the order form asks, limited by the server's plan. Discord allows 5 inputs in one form. */
async function formSpec(guildId, settings) {
  const plan = await premium.getPlan(guildId);
  const methods = plan.paymentMenu ? (settings.payment_methods ?? []).slice(0, 10) : [];
  const textSlots = Math.max(0, Math.min(5 - (methods.length ? 1 : 0), plan.formQuestions));
  return { questions: (settings.form_questions ?? []).slice(0, textSlots), methods };
}

function orderFormModal({ questions, methods }, t) {
  const modal = new ModalBuilder().setCustomId('order_form').setTitle(t('ticket.order_form_title'));
  questions.forEach((q, idx) => {
    modal.addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId(`q${idx}`).setLabel(String(q).slice(0, 45)).setStyle(TextInputStyle.Paragraph)
          .setRequired(true).setMaxLength(300),
      ),
    );
  });
  if (methods.length) {
    const select = new StringSelectMenuBuilder().setCustomId('pay').setPlaceholder(t('form.payment_placeholder'))
      .setMinValues(1).setMaxValues(1)
      .addOptions(methods.map((m) => ({ label: String(m).slice(0, 25), value: String(m).slice(0, 25) })));
    modal.addLabelComponents(new LabelBuilder().setLabel(t('form.payment_label')).setStringSelectMenuComponent(select));
  }
  return modal;
}

/** Order Now: runs the checks, shows the order form if the server configured one, else opens the ticket. */
async function onOrderButton(i) {
  const ctx = await precheck(i, 'order');
  if (!ctx) return;
  const spec = await formSpec(i.guild.id, ctx.settings);
  if (spec.questions.length || spec.methods.length) return i.showModal(orderFormModal(spec, await i18n.forGuild(i.guild.id)));
  return createTicket(i, 'order', ctx, null);
}

/** Order form submitted. */
async function onOrderForm(i) {
  const ctx = await precheck(i, 'order');
  if (!ctx) return;
  const t = await i18n.forGuild(i.guild.id);
  const { questions, methods } = await formSpec(i.guild.id, ctx.settings);
  const answers = questions.map((q, idx) => ({ q, a: i.fields.getTextInputValue(`q${idx}`).trim() }));
  if (methods.length) {
    const [choice] = i.fields.getStringSelectValues('pay');
    if (choice && methods.some((m) => String(m).slice(0, 25) === choice)) answers.push({ q: t('form.payment_label'), a: choice });
  }
  return createTicket(i, 'order', ctx, answers);
}

async function onSupportButton(i) {
  const ctx = await precheck(i, 'support');
  if (!ctx) return;
  return createTicket(i, 'support', ctx, null);
}

async function createTicket(i, type, { post, room, settings }, answers) {
  const guild = i.guild;
  const t = await i18n.forGuild(guild.id);
  const lockKey = `${i.user.id}:${post.message_id}:${type}`;
  if (inflight.has(lockKey)) return say(i, 'warn', t('ticket.opening'));
  inflight.add(lockKey);

  try {
    await i.deferReply({ flags: MessageFlags.Ephemeral });

    const category = await guild.channels.fetch(room.category_id).catch(() => null);
    if (!category) return say(i, 'err', t('ticket.category_missing'));

    const authorMember = type === 'order' ? await guild.members.fetch(post.author_id).catch(() => null) : null;

    const overwrites = [
      { id: guild.roles.everyone.id, deny: [P.ViewChannel] },
      { id: i.user.id, allow: MEMBER_PERMS },
      { id: guild.members.me.id, allow: [...MEMBER_PERMS, P.ManageChannels, P.ManageMessages] },
    ];
    if (authorMember) overwrites.push({ id: authorMember.id, allow: MEMBER_PERMS });
    if (settings.support_role_id && guild.roles.cache.has(settings.support_role_id)) {
      overwrites.push({ id: settings.support_role_id, allow: [...MEMBER_PERMS, P.ManageMessages] });
    }

    const channel = await guild.channels.create({
      name: `${type}-${slug(i.member?.displayName ?? i.user.username)}`,
      type: ChannelType.GuildText,
      parent: category.id,
      permissionOverwrites: overwrites,
      topic: `ticket:${type} | customer:${i.user.id}`,
      reason: `Ticket opened by ${i.user.tag}`,
    });

    const postUrl = post.post_message_id
      ? `https://discord.com/channels/${guild.id}/${post.channel_id}/${post.post_message_id}`
      : null;

    const welcomeImg = settings.welcome_file ? await db.getWelcomeImage(guild.id).catch(() => null) : null;

    const ticket = await db.createTicket({
      guild_id: guild.id,
      channel_id: channel.id,
      customer_id: i.user.id,
      author_id: authorMember ? authorMember.id : null,
      type,
      post_id: post.message_id,
      post_url: postUrl,
      answers: answers?.length ? answers : null,
      welcome_image: welcomeImg ? `welcome${path.extname(welcomeImg.name) || '.png'}` : null,
    });

    await channel.send({
      components: ui.ticketPanel(ticket, settings, await premium.brandColor(guild.id, settings)),
      files: welcomeImg ? [new AttachmentBuilder(welcomeImg.buffer, { name: ticket.welcome_image })] : [],
      flags: V2,
      allowedMentions: {
        users: [ticket.customer_id, ticket.author_id].filter(Boolean),
        roles: settings.support_role_id ? [settings.support_role_id] : [],
      },
    });

    await say(i, 'ok', t('ticket.opened', { channel }));
    await log(guild, 'tickets', 'ok', `## ${E.ticket} ${t('ticket.log_new_title', { id: ticket.id })}`,
      t('ticket.log_new_body', { code: ticket.code, type: type === 'order' ? t('ticket.type_order') : t('ticket.type_support'), user: i.user.id, channel }));
  } catch (e) {
    console.error('[createTicket]', e);
    await say(i, 'err', t('ticket.create_failed')).catch(() => {});
  } finally {
    inflight.delete(lockKey);
  }
}

// =====================================================================
// support tools
// =====================================================================
async function resetPanel(message, ticket, settings) {
  await message.edit({ components: ui.ticketPanel(ticket, settings, await premium.brandColor(message.guildId, settings)), flags: V2, allowedMentions: { parse: [] } }).catch(() => {});
}

async function openTicketOrFail(i) {
  const ticket = await db.getTicketByChannel(i.channelId);
  if (!ticket || ticket.status !== 'open') {
    await say(i, 'err', (await i18n.forGuild(i.guildId))('ticket.not_open'));
    return null;
  }
  return ticket;
}

async function onSupportMenu(i) {
  const ticket = await openTicketOrFail(i);
  if (!ticket) return;
  const settings = await db.getSettings(i.guildId);
  const t = i18n.forLang(settings.language);

  if (!isSupport(i.member, settings)) {
    await say(i, 'err', t('ticket.menu_staff_only'));
    return;
  }

  const choice = i.values[0];

  if (choice === 'reload') {
    return i.update({ components: ui.ticketPanel(ticket, settings, await premium.brandColor(i.guildId, settings)), flags: V2, allowedMentions: { parse: [] } });
  }

  if (choice === 'add_member' || choice === 'remove_member') {
    const adding = choice === 'add_member';
    const picker = new UserSelectMenuBuilder()
      .setCustomId(adding ? 'ticket:add' : 'ticket:remove')
      .setPlaceholder(adding ? t('ticket.pick_add_placeholder') : t('ticket.pick_remove_placeholder'))
      .setMinValues(1)
      .setMaxValues(1);
    await i.reply({
      content: `${adding ? E.addMember : E.removeMember} ${t('ticket.pick_member')}`,
      components: [new ActionRowBuilder().addComponents(picker)],
      flags: EPH,
    });
    return resetPanel(i.message, ticket, settings);
  }

  if (choice === 'transfer') {
    const picker = new ChannelSelectMenuBuilder()
      .setCustomId('ticket:transfer')
      .setPlaceholder(t('ticket.pick_category_placeholder'))
      .setChannelTypes(ChannelType.GuildCategory)
      .setMinValues(1)
      .setMaxValues(1);
    await i.reply({
      content: `${E.transfer} ${t('ticket.pick_category')}`,
      components: [new ActionRowBuilder().addComponents(picker)],
      flags: EPH,
    });
    return resetPanel(i.message, ticket, settings);
  }

  if (choice === 'rename') {
    const modal = new ModalBuilder().setCustomId('ticket:rename_modal').setTitle(t('ticket.rename_title')).addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId('name').setLabel(t('ticket.rename_label')).setStyle(TextInputStyle.Short)
          .setMinLength(1).setMaxLength(90).setRequired(true),
      ),
    );
    await i.showModal(modal);
    return resetPanel(i.message, ticket, settings);
  }
}

async function onMemberPicked(i, adding) {
  const ticket = await openTicketOrFail(i);
  if (!ticket) return;
  const settings = await db.getSettings(i.guildId);
  const t = i18n.forLang(settings.language);
  if (!isSupport(i.member, settings)) return i.update({ content: `${E.err} ${t('common.support_only')}`, components: [] });

  const userId = i.values[0];
  const target = await i.guild.members.fetch(userId).catch(() => null);
  if (!target) return i.update({ content: `${E.err} ${t('ticket.member_missing')}`, components: [] });
  if (target.user.bot) return i.update({ content: `${E.err} ${t('ticket.member_bot')}`, components: [] });

  if (adding) {
    await i.channel.permissionOverwrites.edit(target.id, {
      ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true, EmbedLinks: true,
    });
    await i.update({ content: `${E.ok} ${t('ticket.member_added', { user: target })}`, components: [] });
    await i.channel.send({ content: `${E.addMember} ${t('ticket.member_added_log', { by: i.user, target })}`, allowedMentions: { users: [target.id] } });
  } else {
    if ([ticket.customer_id, ticket.author_id].includes(target.id)) {
      return i.update({ content: `${E.err} ${t('ticket.cannot_remove_owner')}`, components: [] });
    }
    await i.channel.permissionOverwrites.delete(target.id);
    await i.update({ content: `${E.ok} ${t('ticket.member_removed', { user: target })}`, components: [] });
    await i.channel.send({ content: `${E.removeMember} ${t('ticket.member_removed_log', { by: i.user, target })}`, allowedMentions: { parse: [] } });
  }
}

async function onTransferPicked(i) {
  const ticket = await openTicketOrFail(i);
  if (!ticket) return;
  const t = await i18n.forGuild(i.guildId);
  if (!isSupport(i.member, await db.getSettings(i.guildId))) return i.update({ content: `${E.err} ${t('common.support_only')}`, components: [] });

  const category = i.channels.first();
  try {
    await i.channel.setParent(category.id, { lockPermissions: false, reason: `Ticket #${ticket.id} transferred by ${i.user.tag}` });
  } catch {
    return i.update({ content: `${E.err} ${t('ticket.transfer_failed')}`, components: [] });
  }
  await i.update({ content: `${E.ok} ${t('ticket.transferred', { category: category.name })}`, components: [] });
  await i.channel.send({ content: `${E.transfer} ${t('ticket.transferred_log', { by: i.user, category: category.name })}`, allowedMentions: { parse: [] } });
}

async function onRenameModal(i) {
  const ticket = await openTicketOrFail(i);
  if (!ticket) return;
  const t = await i18n.forGuild(i.guildId);
  if (!isSupport(i.member, await db.getSettings(i.guildId))) return say(i, 'err', t('common.support_only'));

  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const name = i.fields.getTextInputValue('name').trim();
  // Discord allows only 2 renames per 10 minutes; don't leave the user hanging.
  const result = await withTimeout(i.channel.setName(name), 8000).catch(() => 'error');
  if (result === 'timeout') return say(i, 'warn', t('ticket.rename_limited'));
  if (result === 'error') return say(i, 'err', t('ticket.rename_failed'));
  return say(i, 'ok', t('ticket.renamed', { name: i.channel.name }));
}

/** Claim / release the ticket. */
async function onClaim(i) {
  const ticket = await openTicketOrFail(i);
  if (!ticket) return;
  const settings = await db.getSettings(i.guildId);
  const t = i18n.forLang(settings.language);
  if (!isSupport(i.member, settings)) return say(i, 'err', t('ticket.claim_staff_only'));

  if (ticket.claimed_by && ticket.claimed_by !== i.user.id && !isAdmin(i.member)) {
    return say(i, 'warn', t('ticket.claimed_by_other', { user: ticket.claimed_by }));
  }
  const next = ticket.claimed_by ? null : i.user.id;
  await db.updateTicket(ticket.id, { claimed_by: next });

  await i.update({ components: ui.ticketPanel({ ...ticket, claimed_by: next }, settings, await premium.brandColor(i.guildId, settings)), flags: V2, allowedMentions: { parse: [] } });
  await i.channel
    .send({ content: next ? `${E.claim} ${t('ticket.claimed_log', { user: i.user })}` : `${E.unclaim} ${t('ticket.unclaimed_log', { user: i.user })}`, allowedMentions: { parse: [] } })
    .catch(() => {});
}

// =====================================================================
// closing
// =====================================================================
function canClose(i, ticket, settings) {
  return isSupport(i.member, settings) || i.user.id === ticket.customer_id || i.user.id === ticket.author_id;
}

async function onCloseButton(i) {
  const ticket = await openTicketOrFail(i);
  if (!ticket) return;
  const settings = await db.getSettings(i.guildId);
  const t = i18n.forLang(settings.language);
  if (!canClose(i, ticket, settings)) return say(i, 'err', t('ticket.close_not_allowed'));

  return i.reply({
    content: `${E.pick} ${t('ticket.pick_reason')}`,
    components: [new ActionRowBuilder().addComponents(ui.closeReasonMenu(t.lang))],
    flags: EPH,
  });
}

async function onCloseReason(i) {
  const settings = await db.getSettings(i.guildId);
  const t = i18n.forLang(settings.language);
  const ticket = await db.getTicketByChannel(i.channelId);
  if (!ticket || ticket.status !== 'open') return i.update({ content: `${E.err} ${t('ticket.not_open')}`, components: [] });
  if (!canClose(i, ticket, settings)) return i.update({ content: `${E.err} ${t('common.not_allowed')}`, components: [] });

  const key = i.values[0];
  if (key === 'other') {
    const modal = new ModalBuilder().setCustomId('ticket:close_modal').setTitle(t('ticket.close_modal_title')).addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId('reason').setLabel(t('ticket.close_reason_label')).setStyle(TextInputStyle.Paragraph)
          .setMinLength(2).setMaxLength(200).setRequired(true),
      ),
    );
    return i.showModal(modal);
  }

  await i.update({ content: `${E.wait} ${t('ticket.closing')}`, components: [] });
  await closeTicket(i.client, ticket, { reason: ui.reasonLabel(t.lang, key), closedBy: i.user.id, key });
}

async function onCloseModal(i) {
  const settings = await db.getSettings(i.guildId);
  const t = i18n.forLang(settings.language);
  const ticket = await db.getTicketByChannel(i.channelId);
  if (!ticket || ticket.status !== 'open') return say(i, 'err', t('ticket.not_open'));
  if (!canClose(i, ticket, settings)) return say(i, 'err', t('common.not_allowed'));

  await say(i, 'ok', t('ticket.closing'));
  const reason = i.fields.getTextInputValue('reason').trim();
  await closeTicket(i.client, ticket, { reason: t('ticket.reason_other', { reason }), closedBy: i.user.id, key: 'other' });
}

/**
 * Closes a ticket: marks it closed (atomically), builds a transcript, logs it (with the internal
 * notes), DMs the customer a rating prompt (falls back to the ticket channel), then deletes the channel.
 */
async function closeTicket(client, ticket, { reason, closedBy, key = 'other' }) {
  if (!(await db.closeTicket(ticket.id, reason, closedBy, key))) return false; // someone else closed it first

  const guild = await client.guilds.fetch(ticket.guild_id).catch(() => null);
  if (!guild) return true;
  const channel = await guild.channels.fetch(ticket.channel_id).catch(() => null);
  const settings = await db.getSettings(ticket.guild_id);
  const t = i18n.forLang(settings.language);
  const fresh = { ...((await db.getTicket(ticket.id)) ?? ticket) };
  const closer = closedBy === 'auto' ? t('ticket.closer_auto') : `<@${closedBy}>`;

  let transcript = null;
  if (channel) {
    transcript = await buildTranscript(channel, ticket, t.lang).catch((e) => {
      console.error('[transcript]', e);
      return null;
    });
    await channel
      .send(notice('warn', t('ticket.closed_notice', { closer, reason }), { ephemeral: false }))
      .catch(() => {});
  }

  const logParts = [
    `## ${E.lock} ${t('ticket.log_closed_title', { id: ticket.id })}`,
    `${t('ticket.log_closed_body', { user: ticket.customer_id, closer, reason })}${fresh.claimed_by ? `\n${t('ticket.log_claimed_by', { user: fresh.claimed_by })}` : ''}`,
  ];
  if (fresh.notes?.length) {
    logParts.push('---', `**${E.note} ${t('ticket.log_notes')}**\n${fresh.notes.slice(-10).map((n) => `• <@${n.by}>: ${ui.safe(n.text)}`).join('\n')}`);
  }
  const code = fresh.code ?? ticket.code;
  logParts[1] += `\n${t('ticket.log_code', { code })}`;
  await log(guild, 'tickets', 'err', ...logParts);
  if (transcript) {
    const name = `${code}-${transcript.name}`;
    // stored in MongoDB so it can be fetched later with /transcript code:<code>
    await db.saveTranscript(code, guild.id, ticket.id, transcript.buffer, name).catch((e) => console.error('[transcript:save]', e));
    // plain-text code in the message + in the file name => searchable in the log channel
    await logFile(guild, 'transcripts',
      `${E.file} ${t('ticket.transcript_msg', { id: ticket.id, code, customer: ticket.customer_id })}`,
      { buffer: transcript.buffer, name });
  }

  // rating prompt: DM first, fall back to the ticket channel
  const prompt = ui.ratingPrompt(fresh, reason, settings);
  let delivered = false;
  const user = await client.users.fetch(ticket.customer_id).catch(() => null);
  if (user) {
    try {
      await user.send(prompt);
      if (transcript) {
        await user.send({ files: [new AttachmentBuilder(transcript.buffer, { name: transcript.name })] }).catch(() => {});
      }
      delivered = true;
    } catch {
      /* DMs closed */
    }
  }
  if (!delivered && channel) {
    await channel.send({ ...prompt, allowedMentions: { users: [ticket.customer_id] } }).catch(() => {});
  }

  if (channel) {
    setTimeout(() => channel.delete(`Ticket #${ticket.id} closed`).catch(() => {}), delivered ? 5000 : 90000);
  }
  return true;
}

module.exports = {
  onOrderButton, onOrderForm, onSupportButton, closeTicket,
  onSupportMenu, onMemberPicked, onTransferPicked, onRenameModal, onClaim,
  onCloseButton, onCloseReason, onCloseModal,
  _test: { formSpec, orderFormModal },
};
