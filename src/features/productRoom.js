// Handles every message sent in an enabled product room.
//   mention in the message   -> delete + DM warning
//   plain message            -> delete, then re-post as ONE "App" message (webhook, member's display
//                               name + avatar): text, attachments, room mention BELOW, 4 buttons.
//                               A separate message with the separator line follows it.
const { WebhookClient, AttachmentBuilder } = require('discord.js');
const db = require('../db');
const i18n = require('../i18n');
const { canBypass, canMention } = require('../utils/perms');
const { log } = require('../utils/logger');
const alerts = require('../utils/alerts');
const { E } = require('../emojis');
const messages = require('../utils/messages');
const post = require('./postView');
const { SUPPORT_URL } = require('../config');

const EVERYONE_RE = /@(everyone|here)/i;
const extractIds = (content, re) => [...new Set([...content.matchAll(re)].map((m) => m[1]))];
const MAX_FILE_MB = { 0: 10, 1: 10, 2: 50, 3: 100 }; // per-file upload limit by server boost tier
const webhookCache = new Map(); // channelId -> WebhookClient
const lastPost = new Map();     // "guild:user" -> timestamp (cooldown; single-process bot)

// ---------- helpers ----------
/** Webhook usernames can't contain "discord" / "clyde"; keep 2..80 chars. */
function cleanName(name) {
  let s = String(name || '')
    .replace(/(discord|clyde)/gi, (m) => `${m[0]}​${m.slice(1)}`)
    .replace(/[@#:`]/g, '')
    .trim();
  if (s.length < 2) s = 'Member';
  return s.slice(0, 80);
}

/** Lower-case + unify Arabic letter variants + drop diacritics, so word matching is forgiving. */
const normalize = (s) =>
  String(s).toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');

const premium = require('../premium');
const { matcher } = require('../utils/textmatch');

const findBannedWord = (content, words) => {
  const text = normalize(content);
  return words.find((w) => w && text.includes(normalize(w)));
};

async function downloadAttachments(message) {
  const maxBytes = (MAX_FILE_MB[message.guild.premiumTier] ?? 10) * 1024 * 1024;
  const files = [];
  const skipped = [];
  for (const a of message.attachments.values()) {
    if (files.length >= post.MAX_FILES) { skipped.push(a.name); continue; }
    if (a.size > maxBytes) { skipped.push(a.name); continue; }
    try {
      const res = await fetch(a.url);
      if (!res.ok) { skipped.push(a.name); continue; }
      files.push({
        attachment: Buffer.from(await res.arrayBuffer()),
        name: a.name,
        description: a.description ?? undefined,
        contentType: a.contentType?.split(';')[0] ?? '',
      });
    } catch {
      skipped.push(a.name);
    }
  }
  return { files, skipped };
}

// ---------- webhook ----------
async function createWebhook(channel) {
  const wh = await channel.createWebhook({ name: 'Product Poster', reason: 'Re-post product messages' });
  await db.setRoomWebhook(channel.id, wh.id, wh.token);
  const client = new WebhookClient({ id: wh.id, token: wh.token });
  webhookCache.set(channel.id, client);
  return client;
}

async function getWebhook(channel, room) {
  const cached = webhookCache.get(channel.id);
  if (cached) return cached;
  if (room.webhook_id && room.webhook_token) {
    const client = new WebhookClient({ id: room.webhook_id, token: room.webhook_token });
    webhookCache.set(channel.id, client);
    return client;
  }
  return createWebhook(channel);
}

/** Send through the webhook; recreate it once if it was deleted, retry once on a bad username. */
async function sendViaWebhook(channel, room, payload) {
  let attempt = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const wh = await getWebhook(channel, room);
    try {
      return await wh.send(payload);
    } catch (e) {
      attempt += 1;
      if (e.code === 10015 && attempt === 1) { // Unknown Webhook
        webhookCache.delete(channel.id);
        await db.setRoomWebhook(channel.id, null, null);
        room = { ...room, webhook_id: null, webhook_token: null };
        continue;
      }
      if (e.code === 50035 && e.rawError?.errors?.username && payload.username !== 'Member' && attempt <= 2) {
        payload = { ...payload, username: 'Member' };
        continue;
      }
      throw e;
    }
  }
}

/** Mentions typed by a whitelisted member keep pinging; the room mention is added on the last message. */
function mergeMentions(room, extra) {
  const out = { ...room };
  const roles = [...new Set([...(room.roles ?? []), ...extra.roles])];
  if (roles.length) out.roles = roles; else delete out.roles;
  if (extra.users.length) out.users = extra.users;
  if (!out.parse && !out.roles && !out.users) out.parse = [];
  return out;
}

async function sendAll(channel, room, identity, parts, mentionOptions, extra) {
  const sentIds = [];
  for (let i = 0; i < parts.length; i += 1) {
    const last = i === parts.length - 1;
    const base = { parse: [], ...(extra.roles.length ? { roles: extra.roles } : {}), ...(extra.users.length ? { users: extra.users } : {}) };
    if (base.roles || base.users) delete base.parse;
    const sent = await sendViaWebhook(channel, room, {
      ...identity,
      ...parts[i],
      allowedMentions: last ? mergeMentions(mentionOptions, extra) : base,
    });
    sentIds.push(sent.id);
  }
  return sentIds;
}

/** V2 layout first; if Discord rejects it through the webhook, fall back to a classic message. */
async function sendPost(channel, room, identity, data, mention, extra, lang) {
  try {
    return await sendAll(channel, room, identity, post.buildPostMessages({ ...data, mention, lang }), mention.allowedMentions, extra);
  } catch (e) {
    if (e.code !== 50035 || e.rawError?.errors?.username) throw e;
    console.warn('[productRoom] V2 layout rejected, using classic message:', e.message);
    return sendAll(channel, room, identity, post.buildLegacyMessages({ ...data, mention, lang }), mention.allowedMentions, extra);
  }
}

// ---------- separator line (its own message) ----------
async function sendLine(channel, room, settings) {
  const img = (room.line_file && (await db.getRoomLine(channel.id))) || (settings.line_file && (await db.getLineImage(channel.guild.id)));
  if (img) return channel.send({ files: [new AttachmentBuilder(img.buffer, { name: img.name })] });
  return channel.send({ content: post.DEFAULT_LINE });
}

// ---------- small utils ----------
async function dm(user, content) {
  try {
    await user.send({ content, allowedMentions: { parse: [] } });
    return true;
  } catch {
    return false; // DMs closed
  }
}

/** Deletes the member's original message. Returns false (and alerts the owner) if the bot isn't allowed to. */
async function deleteOriginal(message, t) {
  try {
    await message.delete();
    return true;
  } catch (e) {
    if (e.code === 10008) return true; // already gone
    await alerts.reportFailure({
      guild: message.guild, channel: message.channel, permission: 'Manage Messages',
      action: t('room.act.delete'), error: e,
    });
    return false;
  }
}

// ---------- main handler ----------
async function handleProductMessage(message, room) {
  const { guild, channel, author } = message;
  if (!room.enabled) return; // draft room: not live until confirmed from the preview
  const settings = await db.getSettings(guild.id);
  const t = i18n.forLang(await i18n.getLang(guild.id));

  const member = message.member ?? (await guild.members.fetch(author.id).catch(() => null));
  const wl = await db.getWhitelist(guild.id);
  if (member && canBypass(member, wl)) {
    if (process.env.DEBUG) console.log(`[productRoom] skipped ${author.tag}: whitelisted (no delete)`);
    return;
  }

  // 0a) only members with a seller role may post (room roles win over the server-wide /seller-roles)
  const sellerRoles = room.seller_role_ids?.length ? room.seller_role_ids : (settings.seller_roles ?? []);
  if (sellerRoles.length && !(member && sellerRoles.some((id) => member.roles.cache.has(id)))) {
    if (await deleteOriginal(message, t)) {
      await dm(author, t('room.dm.not_seller', { e: E.warn, channel: channel.id, roles: sellerRoles.map((id) => `<@&${id}>`).join(' ') }));
    }
    return;
  }

  // 0) users the bot owner blocked everywhere
  if (await db.getGlobalBan(author.id)) {
    if (await deleteOriginal(message, t)) await dm(author, t('room.dm.global_banned', { e: E.blacklist, url: SUPPORT_URL }));
    return;
  }

  // 1) mentions: @everyone/@here are always forbidden; roles and members only for whitelisted "mention" users
  const roleIds = extractIds(message.content, /<@&(\d+)>/g);
  const userIds = extractIds(message.content, /<@!?(\d+)>/g);
  const mayMention = !!member && canMention(member, wl);
  const hasMention = EVERYONE_RE.test(message.content) || message.mentions.everyone
    || ((roleIds.length > 0 || userIds.length > 0) && !mayMention);
  const extra = mayMention ? { roles: roleIds, users: userIds } : { roles: [], users: [] };
  if (hasMention) {
    if (!(await deleteOriginal(message, t))) return;
    await dm(author, messages.get(settings, 'warning', { user: `<@${author.id}>`, channel: `<#${channel.id}>` }));
    await log(guild, 'posts', 'warn', t('room.log.mention_title', { e: E.warn }), t('room.log.mention_body', { user: author.id, channel: channel.id }));
    return;
  }

  // 2) empty message (e.g. sticker only) -> nothing to re-post
  const content = message.content.trim();
  if (!content && message.attachments.size === 0) {
    if (await deleteOriginal(message, t)) await dm(author, t('room.dm.empty', { e: E.warn, channel: channel.id }));
    return;
  }

  // 2b) banned words
  // Premium servers get the smart filter (n1tr0, 7ـساب, ب9ت ...); Free keeps the basic one.
  const words = settings.banned_words ?? [];
  const banned = words.length && (await premium.isPremium(guild.id)) ? matcher(words)(content) : findBannedWord(content, words);
  if (banned) {
    if (!(await deleteOriginal(message, t))) return;
    await dm(author, t('room.dm.banned', { e: E.words, channel: channel.id }));
    await log(guild, 'posts', 'warn', t('room.log.banned_title', { e: E.words }),
      t('room.log.banned_body', { user: author.id, channel: channel.id, word: banned }));
    return;
  }

  // 2c) cooldown between posts
  const cooldownMs = (settings.post_cooldown ?? 0) * 1000;
  if (cooldownMs > 0) {
    const key = `${guild.id}:${author.id}`;
    const wait = (lastPost.get(key) ?? 0) + cooldownMs - Date.now();
    if (wait > 0) {
      if (await deleteOriginal(message, t)) {
        await dm(author, t('room.dm.cooldown', { e: E.cooldown, seconds: Math.ceil(wait / 1000), channel: channel.id }));
      }
      return;
    }
  }

  // 3) plain message -> download files first (their links die once the message is deleted)
  const { files, skipped } = await downloadAttachments(message);
  let body = content;
  if (message.reference?.messageId) {
    const url = `https://discord.com/channels/${guild.id}/${message.reference.channelId ?? channel.id}/${message.reference.messageId}`;
    body = `${t('room.reply_to', { url })}\n${body}`.trim();
  }
  if (skipped.length) {
    body = `${body}\n${t('room.skipped', { e: E.warn, files: skipped.join(t('room.list_sep')) })}`.trim();
  }

  if (!(await deleteOriginal(message, t))) return;
  if (cooldownMs > 0) lastPost.set(`${guild.id}:${author.id}`, Date.now());

  // 4) the App message: text + attachments + mention below + buttons — one message
  const mention = post.roomMention(room);
  const identity = {
    username: cleanName(member?.displayName ?? author.globalName ?? author.username),
    avatarURL: (member ?? author).displayAvatarURL({ extension: 'png', size: 256 }),
  };

  let ids;
  try {
    ids = await sendPost(channel, room, identity, { content: body, files }, mention, extra, settings.language);
  } catch (e) {
    await alerts.reportFailure({
      guild, channel, permission: 'Manage Webhooks / Send Messages / Embed Links / Attach Files',
      action: t('room.act.post'), error: e,
    });
    await dm(author, t('room.dm.failed', { e: E.err, channel: channel.id, content: content.slice(0, 1800) }));
    return;
  }

  // 5) the separator line, as its own message
  let lineId = null;
  try {
    lineId = (await sendLine(channel, room, settings)).id;
  } catch (e) {
    await alerts.reportFailure({ guild, channel, permission: 'Send Messages / Attach Files', action: t('room.act.line'), error: e });
  }

  // 6) remember the post: buttons live on the LAST message of the App post
  const controlId = ids[ids.length - 1];
  await db.addPost({
    message_id: controlId,
    guild_id: guild.id,
    channel_id: channel.id,
    author_id: author.id,
    post_message_id: ids[0],
    post_message_ids: ids,
    line_message_id: lineId,
    content: content.slice(0, 1500),
    attachment_names: files.map((f) => f.name),
  });

  await log(guild, 'posts', 'brand', t('room.log.copied_title', { e: E.ticket }),
    t('room.log.copied_body', { user: author.id, channel: channel.id, url: `https://discord.com/channels/${guild.id}/${channel.id}/${ids[0]}`, count: files.length }));
}

module.exports = { handleProductMessage, getWebhook, sendLine };
