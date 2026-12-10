// Builds the replacement ("App") post: member text, attachments, the room mention BELOW the text
// and the buttons, all in ONE message (Components V2, no Container). Also used by the preview.
const {
  TextDisplayBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder, FileBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags,
} = require('discord.js');
const { E, comp } = require('../emojis');
const i18n = require('../i18n');

// A Components V2 message may carry at most 4000 characters of text in total (all text blocks),
// and 10 attachments. Legacy messages are limited to 2000 characters.
const V2_TEXT_LIMIT = 4000;
const LEGACY_TEXT_LIMIT = 2000;
const MAX_FILES = 10;

// The default separator line, exactly as requested.
const DEFAULT_LINE = '-# ~~                                                                                                                                                                   ~~';

// ---------- mention ----------
/** Room mention text + the allowedMentions that make it actually ping. */
function roomMention(room) {
  const tokens = [];
  if (room.mention_type === 'everyone') tokens.push('@everyone');
  if (room.mention_type === 'here') tokens.push('@here');
  const roles = room.mention_role_ids ?? [];
  for (const id of roles) tokens.push(`<@&${id}>`);
  const allowedMentions = {};
  if (room.mention_type === 'everyone' || room.mention_type === 'here') allowedMentions.parse = ['everyone'];
  if (roles.length) allowedMentions.roles = roles;
  if (!tokens.length) allowedMentions.parse = [];
  return { text: tokens.join(' '), allowedMentions };
}

// ---------- text splitting ----------
/** Splits at a newline, else a space, else hard — never mid-line when a nicer cut exists. */
function splitText(text, max) {
  const out = [];
  let rest = String(text);
  while (rest.length > max) {
    let cut = rest.lastIndexOf('\n', max);
    if (cut < max * 0.5) cut = rest.lastIndexOf(' ', max);
    if (cut < max * 0.5) cut = max;
    out.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).replace(/^[\n ]+/, '');
  }
  if (rest.length || !out.length) out.push(rest);
  return out;
}

/**
 * Splits member text into message-sized pieces and makes sure the LAST piece still has room for
 * the mention that goes under it. `limit` is the per-message text limit.
 */
function planText(text, mentionLength, limit) {
  const reserve = mentionLength ? mentionLength + 2 : 0;
  const parts = splitText(text, limit);
  const last = parts[parts.length - 1];
  if (last.length + reserve > limit) {
    parts.pop();
    parts.push(...splitText(last, limit - reserve));
  }
  return parts;
}

// ---------- attachments ----------
const safeName = (name, idx) => {
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 ? name.slice(dot).replace(/[^A-Za-z0-9.]/g, '').slice(0, 10) : '';
  const base = (dot > 0 ? name.slice(0, dot) : name).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 40) || 'file';
  return `${idx + 1}_${base}${ext}`;
};

/**
 * Classifies downloaded files. `spoiler` keeps the original "SPOILER_" state (hidden until clicked).
 * files: [{ attachment: Buffer, name, description, contentType }]
 */
function prepareFiles(files) {
  return files.slice(0, MAX_FILES).map((f, idx) => {
    const type = f.contentType ?? '';
    return {
      upload: { attachment: f.attachment, name: safeName(f.name, idx), description: f.description },
      kind: type.startsWith('image/') || type.startsWith('video/') ? 'media' : 'file',
      spoiler: /^SPOILER_/i.test(f.name),
      description: f.description,
      originalName: f.name,
    };
  });
}

// ---------- buttons ----------
/** The fixed buttons under every post. `disabled` is used by the preview. */
function controlRow({ disabled = false, sold = false, lang = i18n.DEFAULT_LANG } = {}) {
  const t = i18n.forLang(lang);
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('order').setLabel(t('ui.btn.order')).setEmoji(comp(E.order)).setStyle(ButtonStyle.Success).setDisabled(disabled || sold),
    new ButtonBuilder().setCustomId('support').setLabel(t('ui.btn.support')).setEmoji(comp(E.support)).setStyle(ButtonStyle.Secondary).setDisabled(disabled),
    new ButtonBuilder().setCustomId('warn').setLabel(t('ui.btn.warn')).setEmoji(comp(E.warn)).setStyle(ButtonStyle.Danger).setDisabled(disabled),
    new ButtonBuilder().setCustomId('sold').setLabel(t('ui.btn.sold')).setEmoji(comp(E.sold)).setStyle(ButtonStyle.Secondary).setDisabled(disabled || sold),
  );
}

// ---------- the post ----------
const text = (c) => new TextDisplayBuilder().setContent(c);

/**
 * Builds the messages (V2) for one post.
 * Returns [{ components, files, flags }] — all but the last carry only text; the last one carries
 * the final text piece, attachments, the mention and the buttons.
 */
function buildPostMessages({ content, files = [], mention, disabledButtons = false, lang }) {
  const prepared = prepareFiles(files);
  const parts = content ? planText(content, mention.text.length, V2_TEXT_LIMIT) : [];
  const messages = parts.slice(0, -1).map((p) => ({ components: [text(p)], files: [], flags: MessageFlags.IsComponentsV2 }));

  const lastComponents = [];
  if (parts.length) lastComponents.push(text(parts[parts.length - 1]));

  const media = prepared.filter((f) => f.kind === 'media');
  if (media.length) {
    const gallery = new MediaGalleryBuilder();
    for (const f of media) {
      const item = new MediaGalleryItemBuilder().setURL(`attachment://${f.upload.name}`).setSpoiler(f.spoiler);
      if (f.description) item.setDescription(f.description.slice(0, 1024));
      gallery.addItems(item);
    }
    lastComponents.push(gallery);
  }
  for (const f of prepared.filter((x) => x.kind === 'file')) {
    lastComponents.push(new FileBuilder().setURL(`attachment://${f.upload.name}`).setSpoiler(f.spoiler));
  }

  if (mention.text) lastComponents.push(text(mention.text));
  lastComponents.push(controlRow({ disabled: disabledButtons, lang }));

  messages.push({ components: lastComponents, files: prepared.map((f) => f.upload), flags: MessageFlags.IsComponentsV2 });
  return messages;
}

/**
 * Fallback if Discord rejects the V2 layout through the webhook: a classic message
 * (text + mention in `content`, files, buttons). Same ordering guarantees for length.
 */
function buildLegacyMessages({ content, files = [], mention, lang }) {
  const prepared = prepareFiles(files);
  const parts = content ? planText(content, mention.text.length, LEGACY_TEXT_LIMIT) : [];
  const messages = parts.slice(0, -1).map((p) => ({ content: p, files: [], components: [] }));
  const last = [parts[parts.length - 1], mention.text].filter(Boolean).join('\n\n');
  messages.push({
    content: last || undefined,
    files: prepared.map((f) => ({ ...f.upload, name: f.spoiler ? `SPOILER_${f.upload.name}` : f.upload.name })),
    components: [controlRow({ lang })],
  });
  return messages;
}

module.exports = {
  DEFAULT_LINE, V2_TEXT_LIMIT, LEGACY_TEXT_LIMIT, MAX_FILES,
  roomMention, splitText, planText, prepareFiles, controlRow, buildPostMessages, buildLegacyMessages,
};
