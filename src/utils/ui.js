// All Components V2 builders live here so the look stays consistent.
// Every emoji comes from src/emojis.js.
const {
  ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, SeparatorSpacingSize,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, MessageFlags,
  MediaGalleryBuilder, MediaGalleryItemBuilder,
} = require('discord.js');
const { E, comp } = require('../emojis');
const messages = require('./messages');
const i18n = require('../i18n');

const V2 = MessageFlags.IsComponentsV2;
const EPH = MessageFlags.Ephemeral;

const COLORS = { brand: 0x5865f2, ok: 0x57f287, warn: 0xfee75c, err: 0xed4245 };
const ICONS = { ok: E.ok, err: E.err, warn: E.warn, info: E.info };

// Labels are language-aware: use reasonLabel(lang, key).
const CLOSE_REASONS = {
  unavailable: { emoji: E.reasonUnavailable },
  no_reply: { emoji: E.reasonNoReply },
  mistake: { emoji: E.reasonMistake },
  completed: { emoji: E.reasonCompleted },
  duplicate: { emoji: E.reasonDuplicate },
  timeout: { emoji: E.reasonTimeout },
  other: { emoji: E.reasonOther },
};

/** The label of a close reason in `lang` (the key itself if unknown). */
const reasonLabel = (lang, key) => (CLOSE_REASONS[key] ? i18n.tr(lang, `reason.${key}`) : key);

const text = (content) => new TextDisplayBuilder().setContent(String(content).slice(0, 3800));
const sep = () => new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small);
const stars = (n) => E.star.repeat(n) + E.starEmpty.repeat(5 - n);

/** User-supplied text shown inside containers must never ping anyone. */
const safe = (s) => String(s ?? '').replace(/@(everyone|here)/gi, '@​$1').replace(/<@&/g, '<@​&');

/** A container made of text blocks; pass '---' for a divider. */
function box(color, ...parts) {
  const c = new ContainerBuilder().setAccentColor(color);
  for (const p of parts) {
    if (p === '---') c.addSeparatorComponents(sep());
    else c.addTextDisplayComponents(text(p));
  }
  return c;
}

/** A small status message. Ephemeral by default (for interaction replies). */
function notice(kind, message, { ephemeral = true } = {}) {
  return {
    components: [box(COLORS[kind] ?? COLORS.brand, `${ICONS[kind] ?? ''} ${message}`.trim())],
    flags: ephemeral ? V2 | EPH : V2,
    allowedMentions: { parse: [] },
  };
}

/** Reply or edit-reply depending on the interaction state. */
async function say(interaction, kind, message) {
  const p = notice(kind, message);
  if (interaction.deferred || interaction.replied) {
    return interaction.editReply({ components: p.components, flags: V2, allowedMentions: p.allowedMentions });
  }
  return interaction.reply(p);
}

/** Same as say() but for a custom list of text parts inside one container. */
async function sayBox(interaction, color, ...parts) {
  const payload = { components: [box(color, ...parts)], allowedMentions: { parse: [] } };
  if (interaction.deferred || interaction.replied) {
    return interaction.editReply({ ...payload, flags: V2 });
  }
  return interaction.reply({ ...payload, flags: V2 | EPH });
}

/** Like sayBox() but visible to everyone in the channel (help, stats, seller card, rooms overview). */
async function sayPublic(interaction, color, ...parts) {
  const payload = { components: [box(color, ...parts)], allowedMentions: { parse: [] } };
  if (interaction.deferred || interaction.replied) return interaction.editReply({ ...payload, flags: V2 });
  return interaction.reply({ ...payload, flags: V2 });
}

// ---------- ticket panel ----------
function supportMenu(lang) {
  const t = i18n.forLang(lang);
  return new StringSelectMenuBuilder()
    .setCustomId('ticket:menu')
    .setPlaceholder(t('ui.support.placeholder'))
    .addOptions(
      { label: t('ui.support.add_member'), value: 'add_member', emoji: comp(E.addMember), description: t('ui.support.add_member_desc') },
      { label: t('ui.support.remove_member'), value: 'remove_member', emoji: comp(E.removeMember), description: t('ui.support.remove_member_desc') },
      { label: t('ui.support.rename'), value: 'rename', emoji: comp(E.rename), description: t('ui.support.rename_desc') },
      { label: t('ui.support.transfer'), value: 'transfer', emoji: comp(E.transfer), description: t('ui.support.transfer_desc') },
      { label: t('ui.support.reload'), value: 'reload', emoji: comp(E.reload), description: t('ui.support.reload_desc') },
    );
}

/**
 * Components for the first message inside a ticket:
 *   [ text with mentions ]  +  [ container: welcome + info + support menu + claim/close buttons ]
 */
function ticketPanel(ticket, settings, accent = null) {
  const t = i18n.forLang(settings.language);
  const isOrder = ticket.type === 'order';
  const mentions = [`<@${ticket.customer_id}>`];
  if (isOrder && ticket.author_id) mentions.push(`<@${ticket.author_id}>`);
  if (settings.support_role_id) mentions.push(`<@&${settings.support_role_id}>`);

  const welcome = messages.get(settings, 'welcome', {
    user: `<@${ticket.customer_id}>`,
    seller: ticket.author_id ? `<@${ticket.author_id}>` : '',
    ticket: ticket.id,
  });

  const info = [`${E.customer} ${t('ui.panel.customer', { user: ticket.customer_id })}`];
  if (isOrder && ticket.author_id) info.push(`${E.seller} ${t('ui.panel.seller', { user: ticket.author_id })}`);
  if (ticket.post_url) info.push(`${E.link} ${t('ui.panel.post', { url: ticket.post_url })}`);
  info.push(`${E.ticket} ${t('ui.panel.ticket', { id: ticket.id, code: ticket.code ?? '—' })}`);
  if (ticket.claimed_by) info.push(`${E.claim} ${t('ui.panel.claimed', { user: ticket.claimed_by })}`);

  const claimBtn = new ButtonBuilder()
    .setCustomId('ticket:claim')
    .setLabel(ticket.claimed_by ? t('ui.panel.unclaim') : t('ui.panel.claim'))
    .setEmoji(comp(ticket.claimed_by ? E.unclaim : E.claim))
    .setStyle(ticket.claimed_by ? ButtonStyle.Secondary : ButtonStyle.Primary);
  const closeBtn = new ButtonBuilder()
    .setCustomId('ticket:close')
    .setLabel(t('ui.panel.close'))
    .setEmoji(comp(E.close))
    .setStyle(ButtonStyle.Danger);

  const container = new ContainerBuilder()
    .setAccentColor(accent ?? COLORS.brand)
    .addTextDisplayComponents(
      text(isOrder ? `## ${E.panelOrder} ${t('ui.panel.title_order')}` : `## ${E.panelSupport} ${t('ui.panel.title_support')}`),
      text(welcome),
    );

  // optional welcome image (the file is attached to the message when the ticket is opened)
  if (ticket.welcome_image) {
    container.addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${ticket.welcome_image}`)),
    );
  }
  container.addTextDisplayComponents(text(info.join('\n')));

  if (ticket.answers?.length) {
    container
      .addSeparatorComponents(sep())
      .addTextDisplayComponents(
        text(`### ${E.form} ${t('ui.panel.form_title')}\n${ticket.answers.map((a) => `**${safe(a.q)}**\n${safe(a.a)}`).join('\n\n')}`),
      );
  }

  container
    .addSeparatorComponents(sep())
    .addActionRowComponents(new ActionRowBuilder().addComponents(supportMenu(t.lang)))
    .addSeparatorComponents(sep())
    .addActionRowComponents(new ActionRowBuilder().addComponents(claimBtn, closeBtn));

  return [text(mentions.join(' ')), container];
}

function closeReasonMenu(lang) {
  const t = i18n.forLang(lang);
  return new StringSelectMenuBuilder()
    .setCustomId('ticket:close_reason')
    .setPlaceholder(t('ui.close.placeholder'))
    .addOptions(
      Object.entries(CLOSE_REASONS)
        .filter(([key]) => key !== 'timeout')
        .map(([value, r]) => ({ label: reasonLabel(lang, value), value, emoji: comp(r.emoji) })),
    );
}

// ---------- ratings ----------
function starRow(prefix, ticketId) {
  return new ActionRowBuilder().addComponents(
    [1, 2, 3, 4, 5].map((n) =>
      new ButtonBuilder().setCustomId(`${prefix}:${ticketId}:${n}`).setLabel(String(n)).setEmoji(comp(E.star)).setStyle(ButtonStyle.Secondary),
    ),
  );
}

/** Service rating, sent to the customer after the ticket closes. */
function ratingPrompt(ticket, reason, settings) {
  const t = i18n.forLang(settings.language);
  const container = new ContainerBuilder()
    .setAccentColor(COLORS.warn)
    .addTextDisplayComponents(
      text(`## ${E.star} ${t('ui.rating.title')}`),
      text(messages.get(settings, 'rating', { ticket: ticket.id, reason })),
    )
    .addSeparatorComponents(sep())
    .addActionRowComponents(starRow('rate', ticket.id));
  return { components: [container], flags: V2, allowedMentions: { parse: [] } };
}

/** Second step for completed orders: rate the seller. */
function sellerRatingPrompt(ticket, lang) {
  const t = i18n.forLang(lang);
  const container = new ContainerBuilder()
    .setAccentColor(COLORS.warn)
    .addTextDisplayComponents(
      text(`## ${E.seller} ${t('ui.srating.title')}`),
      text(ticket.author_id ? t('ui.srating.text_seller', { seller: ticket.author_id }) : t('ui.srating.text')),
    )
    .addSeparatorComponents(sep())
    .addActionRowComponents(starRow('srate', ticket.id));
  return { components: [container], flags: V2, allowedMentions: { parse: [] } };
}

module.exports = {
  V2, EPH, COLORS, CLOSE_REASONS, reasonLabel,
  text, sep, box, notice, say, sayBox, sayPublic, stars, safe,
  supportMenu, ticketPanel, closeReasonMenu, ratingPrompt, sellerRatingPrompt,
};
