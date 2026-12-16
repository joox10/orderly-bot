// Room preview (sample post exactly as members will see it) and the /rooms overview.
const zlib = require('zlib');
const {
  PermissionFlagsBits: P, AttachmentBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  TextDisplayBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder,
} = require('discord.js');
const db = require('../db');
const i18n = require('../i18n');
const ui = require('../utils/ui');
const { E, comp } = require('../emojis');
const { log } = require('../utils/logger');
const post = require('./postView');

const PAGE_SIZE = 5;
const NEEDS = [P.ViewChannel, P.SendMessages, P.ManageMessages, P.ManageWebhooks, P.AttachFiles, P.EmbedLinks, P.ReadMessageHistory];

// ---------- sample attachment (a small generated PNG, no external dependency) ----------
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function samplePng(w = 480, h = 150) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y += 1) {
    const row = y * (w * 3 + 1);
    for (let x = 0; x < w; x += 1) {
      const o = row + 1 + x * 3;
      raw[o] = 40 + Math.floor((x / w) * 60);      // R
      raw[o + 1] = 60 + Math.floor((y / h) * 80);  // G
      raw[o + 2] = 160 + Math.floor((x / w) * 80); // B
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- helpers ----------
const lineSource = (t, room, settings) => (room.line_file ? t('room.src.own') : settings.line_file ? t('room.src.server') : t('room.src.default'));

// `t` is accepted for API symmetry; the label itself is language-neutral.
function mentionLabel(t, room) {
  const parts = [];
  if (room.mention_type === 'everyone') parts.push('`@everyone`');
  if (room.mention_type === 'here') parts.push('`@here`');
  for (const id of room.mention_role_ids ?? []) parts.push(`<@&${id}>`);
  return parts.join(' ') || '—';
}

// ---------- preview ----------
/**
 * Builds the preview message: the sample App post (disabled buttons, sample attachment, mention),
 * the separator line, and — for draft rooms — Confirm / Cancel buttons.
 */
async function buildPreview(guild, room, { confirmable = false } = {}) {
  const t = await i18n.forGuild(guild.id);
  const settings = await db.getSettings(guild.id);
  const mention = post.roomMention(room);
  const files = [new AttachmentBuilder(samplePng(), { name: '1_sample.png', description: t('room.sample_alt') })];

  const sample = post.buildPostMessages({
    content: t('room.sample_text'),
    files: [{ attachment: samplePng(), name: 'sample.png', description: t('room.sample_alt'), contentType: 'image/png' }],
    mention,
    disabledButtons: true,
    lang: settings.language,
  })[0];
  // the preview shares one set of uploaded files with the rest of the message
  const postComponents = sample.components;

  // separator line
  const img = (room.line_file && (await db.getRoomLine(room.channel_id))) || (settings.line_file && (await db.getLineImage(guild.id)));
  const lineParts = [];
  if (img) {
    const name = `line${img.name.slice(img.name.lastIndexOf('.'))}`;
    files.push(new AttachmentBuilder(img.buffer, { name }));
    lineParts.push(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`)));
  } else {
    lineParts.push(new TextDisplayBuilder().setContent(post.DEFAULT_LINE));
  }

  const header = ui.box(ui.COLORS.brand,
    t('room.pv.title', { channel: room.channel_id }),
    [
      t('room.pv.status', { status: room.enabled ? t('room.status.enabled', { ok: E.ok }) : t('room.status.draft') }),
      t('room.pv.mention', { value: mentionLabel(t, room) }),
      t('room.pv.category', { id: room.category_id }),
      t('room.pv.line', { value: lineSource(t, room, settings) }),
      t('room.pv.sellers', { value: room.seller_role_ids?.length ? room.seller_role_ids.map((id) => `<@&${id}>`).join(' ') : (settings.seller_roles?.length ? t('room.pv.sellers_server') : t('room.pv.sellers_any')) }),
    ].join('\n'),
    '---',
    t('room.pv.footer'));

  const components = [header, ...postComponents, ...lineParts];

  if (confirmable) {
    components.push(
      ui.box(ui.COLORS.warn, t('room.confirm_prompt'))
        .addActionRowComponents(
          new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId(`room_confirm:${room.channel_id}`).setLabel(t('room.confirm_btn')).setEmoji(comp(E.ok)).setStyle(ButtonStyle.Success),
            new ButtonBuilder().setCustomId(`room_cancel:${room.channel_id}`).setLabel(t('room.cancel_btn')).setEmoji(comp(E.err)).setStyle(ButtonStyle.Danger),
          ),
        ),
    );
  }
  return { components, files, flags: ui.V2 | ui.EPH, allowedMentions: { parse: [] } };
}

async function sendPreview(i, room, opts) {
  const payload = await buildPreview(i.guild, room, opts);
  if (i.deferred || i.replied) {
    return i.editReply({ components: payload.components, files: payload.files, flags: ui.V2, allowedMentions: payload.allowedMentions });
  }
  return i.reply(payload);
}

async function requireManage(i, t) {
  if (i.memberPermissions?.has(P.ManageGuild)) return true;
  await ui.say(i, 'err', t('room.need_manage'));
  return false;
}

async function onRoomConfirm(i) {
  const t = await i18n.forGuild(i.guild.id);
  if (!(await requireManage(i, t))) return;
  const channelId = i.customId.split(':')[1];
  const room = await db.getRoom(channelId);
  if (!room) return ui.say(i, 'err', t('room.gone'));
  await db.setRoomEnabled(channelId, true);
  await log(i.guild, 'settings', 'ok', t('room.log.enabled_title', { e: E.ok }),
    t('room.log.enabled_body', { channel: channelId, user: i.user.id, mention: mentionLabel(t, room) }));
  const fresh = await db.getRoom(channelId);
  const view = await buildPreview(i.guild, fresh);
  // keep the already-uploaded sample files; only swap the components
  return i.update({ components: [...view.components, ui.box(ui.COLORS.ok, t('room.enabled_done', { e: E.ok, channel: channelId }))], flags: ui.V2, allowedMentions: { parse: [] } });
}

async function onRoomCancel(i) {
  const t = await i18n.forGuild(i.guild.id);
  if (!(await requireManage(i, t))) return;
  const channelId = i.customId.split(':')[1];
  const room = await db.getRoom(channelId);
  if (room && !room.enabled) {
    await db.deleteRoom(channelId);
    await log(i.guild, 'settings', 'warn', t('room.log.draft_title', { e: E.trash }), t('room.log.draft_body', { channel: channelId, user: i.user.id }));
  }
  return i.update({ components: [ui.box(ui.COLORS.err, t('room.draft_cancelled', { e: E.err }))], files: [], flags: ui.V2, allowedMentions: { parse: [] } });
}

// ---------- /rooms ----------
function roomStatus(t, guild, room) {
  const me = guild.members.me;
  const channel = guild.channels.cache.get(room.channel_id);
  const category = guild.channels.cache.get(room.category_id);
  const problems = [];
  if (!channel) problems.push(t('room.prob.room_deleted'));
  else {
    const missing = channel.permissionsFor(me).missing(NEEDS);
    if (missing.length) problems.push(t('room.prob.missing', { list: missing.join(', ') }));
  }
  if (!category) problems.push(t('room.prob.cat_deleted'));
  else {
    const missing = category.permissionsFor(me).missing([P.ManageChannels, P.ManageRoles]);
    if (missing.length) problems.push(t('room.prob.cat_missing', { list: missing.join(', ') }));
  }
  if (!room.enabled) return { badge: t('room.badge.draft'), problems };
  return { badge: problems.length ? t('room.badge.issue') : t('room.badge.ok'), problems };
}

async function roomsView(guild, page = 0) {
  const t = await i18n.forGuild(guild.id);
  const settings = await db.getSettings(guild.id);
  const rooms = await db.listRooms(guild.id);
  const pages = Math.max(1, Math.ceil(rooms.length / PAGE_SIZE));
  const current = Math.min(Math.max(page, 0), pages - 1);
  const slice = rooms.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);

  const enabled = rooms.filter((r) => r.enabled).length;
  const logs = Object.entries(settings.log_channels ?? {}).map(([k, v]) => `${k}: <#${v}>`).join(' · ');
  const summary = [
    t('room.list.rooms', { total: rooms.length, enabled, drafts: rooms.length - enabled }),
    t('room.list.support', { value: settings.support_role_id ? `<@&${settings.support_role_id}>` : '—' }),
    t('room.list.logs', { value: `${settings.logs_channel_id ? t('room.list.logs_default', { id: settings.logs_channel_id }) : t('room.list.logs_none')}${logs ? ` · ${logs}` : ''}` }),
    t('room.list.line', { value: settings.line_file ? t('room.list.line_image') : t('room.list.line_text') }),
  ].join('\n');

  const components = [ui.box(ui.COLORS.brand, t('room.list.title', { e: E.list }), summary)];

  if (!slice.length) {
    components.push(ui.box(ui.COLORS.warn, t('room.list.empty')));
  }
  for (const room of slice) {
    const { badge, problems } = roomStatus(t, guild, room);
    const lines = [
      `### <#${room.channel_id}> — ${badge}`,
      t('room.pv.mention', { value: mentionLabel(t, room) }),
      t('room.pv.category', { id: room.category_id }),
      t('room.pv.line', { value: lineSource(t, room, settings) }),
    ];
    if (problems.length) lines.push(t('room.list.problems', { e: E.warn, list: problems.join(' | ') }));
    components.push(ui.box(problems.length ? ui.COLORS.err : room.enabled ? ui.COLORS.ok : ui.COLORS.warn, lines.join('\n')));
  }

  if (pages > 1) {
    components.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`rooms_page:${current - 1}`).setLabel(t('room.prev')).setStyle(ButtonStyle.Secondary).setDisabled(current === 0),
        new ButtonBuilder().setCustomId('rooms_noop').setLabel(`${current + 1} / ${pages}`).setStyle(ButtonStyle.Secondary).setDisabled(true),
        new ButtonBuilder().setCustomId(`rooms_page:${current + 1}`).setLabel(t('room.next')).setStyle(ButtonStyle.Secondary).setDisabled(current >= pages - 1),
      ),
    );
  }
  return components;
}

async function onRoomsPage(i) {
  const t = await i18n.forGuild(i.guild.id);
  if (!(await requireManage(i, t))) return;
  const page = Number(i.customId.split(':')[1]);
  return i.update({ components: await roomsView(i.guild, page), flags: ui.V2, allowedMentions: { parse: [] } });
}

module.exports = { buildPreview, sendPreview, onRoomConfirm, onRoomCancel, roomsView, onRoomsPage, mentionLabel, lineSource };
