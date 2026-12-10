// Two-step rating: service (rate:) for every closed ticket, then the seller (srate:) for completed orders.
const { ActionRowBuilder, ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const { E } = require('../emojis');
const alerts = require('../utils/alerts');
const i18n = require('../i18n');

const KINDS = {
  rate: { prefix: 'rate', modal: 'rate_modal', set: db.setRating, field: 'rating' },
  srate: { prefix: 'srate', modal: 'srate_modal', set: db.setSellerRating, field: 'seller_rating' },
};

const parse = (i) => {
  const [kind, id, n] = i.customId.split(':');
  return { kind: kind.replace('_modal', ''), id: Number(id), n: Number(n) };
};

async function onRateButton(i) {
  const { kind, id, n } = parse(i);
  const k = KINDS[kind];
  const ticket = await db.getTicket(id);
  // ratings are clicked in DMs, so the language comes from the ticket's server
  const t = await i18n.forGuild(ticket?.guild_id ?? i.guildId);
  if (!ticket) return ui.say(i, 'err', t('rate.not_found'));
  if (i.user.id !== ticket.customer_id) return ui.say(i, 'err', t('rate.owner_only'));
  if (ticket[k.field] != null) return ui.say(i, 'warn', t('rate.already_before'));

  const modal = new ModalBuilder().setCustomId(`${k.modal}:${id}:${n}`).setTitle(t('rate.modal_title', { title: t(`rate.title.${kind}`), n }))
    .addComponents(new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId('comment').setLabel(t('rate.comment_label')).setStyle(TextInputStyle.Paragraph)
        .setRequired(false).setMaxLength(500)));
  return i.showModal(modal);
}

async function publish(i, ticket, kind, rating, comment) {
  try {
    const settings = await db.getSettings(ticket.guild_id);
    const t = i18n.forLang(settings.language);
    const channelId = settings.ratings_channel_id || settings.logs_channel_id;
    if (!channelId) return;
    const guild = await i.client.guilds.fetch(ticket.guild_id);
    const channel = await guild.channels.fetch(channelId);
    const who = ticket.closed_by && ticket.closed_by !== 'auto' ? `<@${ticket.closed_by}>` : t('rate.who_auto');
    const lines = [t('rate.line_customer', { user: ticket.customer_id }), t('rate.line_ticket', { id: ticket.id, code: ticket.code })];
    if (kind === 'srate') lines.push(t('rate.line_seller', { seller: ticket.author_id ? `<@${ticket.author_id}>` : '—' }));
    else lines.push(t('rate.line_closed_by', { who }), t('rate.line_reason', { reason: ticket.close_reason ?? '—' }));
    await channel.send({
      components: [ui.box(rating >= 4 ? ui.COLORS.ok : rating === 3 ? ui.COLORS.warn : ui.COLORS.err,
        `## ${ui.stars(rating)}  ${t(`rate.heading.${kind}`)}`, lines.join('\n'),
        ...(comment ? ['---', `${E.comment} ${ui.safe(comment)}`] : []))],
      flags: ui.V2, allowedMentions: { parse: [] },
    });
  } catch (e) {
    await alerts.reportFailure({ guild: i.client.guilds.cache.get(ticket.guild_id), permission: 'Send Messages in the ratings channel', action: 'Publishing a rating', error: e });
  }
}

async function onRateModal(i) {
  const { kind, id, n } = parse(i);
  const k = KINDS[kind];
  const rating = Math.min(5, Math.max(1, n));
  const ticket = await db.getTicket(id);
  const t = await i18n.forGuild(ticket?.guild_id ?? i.guildId);
  if (!ticket || i.user.id !== ticket.customer_id) return ui.say(i, 'err', t('rate.not_allowed'));

  const comment = i.fields.getTextInputValue('comment').trim();
  if (!(await k.set(ticket.id, rating, comment))) return ui.say(i, 'warn', t('rate.already'));

  const thanks = ui.notice('ok', t('rate.thanks_stars', { stars: ui.stars(rating) }), { ephemeral: false });
  if (i.isFromMessage()) await i.update({ components: thanks.components, flags: ui.V2 });
  else await i.reply(ui.notice('ok', t('rate.thanks')));

  await publish(i, ticket, kind, rating, comment);

  // step 2: completed order with a known seller -> ask for the seller rating
  if (kind === 'rate' && ticket.close_key === 'completed' && ticket.author_id && ticket.seller_rating == null) {
    await i.followUp(ui.sellerRatingPrompt(ticket, t.lang)).catch((e) => console.error('[rating:seller prompt]', e.message));
  }
}

module.exports = { onRateButton, onRateModal };
