const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const { isSupport } = require('../utils/perms');
const i18n = require('../i18n');
const premium = require('../premium');

const MAX_REPLIES = 25;
const NAME_RE = /^[\p{L}\p{N}_-]{1,25}$/u;

/** {customer} -> mention of the ticket's customer, {staff} -> the staff member sending it. */
const fill = (text, { customer, staff }) => text.replaceAll('{customer}', `<@${customer}>`).replaceAll('{staff}', `<@${staff}>`);

module.exports = {
  fill,
  data: new SlashCommandBuilder()
    .setName('reply')
    .setDescription('Premium: saved answers support can send inside a ticket')
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((s) => s.setName('send').setDescription('Send a saved answer in this ticket (support only)')
      .addStringOption((o) => o.setName('name').setDescription('Which answer').setAutocomplete(true).setRequired(true)))
    .addSubcommand((s) => s.setName('add').setDescription('Save an answer (Manage Server). Use {customer} and {staff} as placeholders')
      .addStringOption((o) => o.setName('name').setDescription('Short name, e.g. payment-info').setMaxLength(25).setRequired(true))
      .addStringOption((o) => o.setName('text').setDescription('The answer').setMaxLength(1500).setRequired(true)))
    .addSubcommand((s) => s.setName('remove').setDescription('Delete a saved answer (Manage Server)')
      .addStringOption((o) => o.setName('name').setDescription('Which answer').setAutocomplete(true).setRequired(true)))
    .addSubcommand((s) => s.setName('list').setDescription('Show the saved answers (support only)')),

  async autocomplete(i) {
    try {
      const settings = await db.getSettings(i.guild.id);
      const typed = i.options.getFocused().toLowerCase();
      const hits = (settings.canned_replies ?? []).filter((r) => r.name.includes(typed)).slice(0, 25);
      await i.respond(hits.map((r) => ({ name: r.name, value: r.name })));
    } catch { /* an expired autocomplete cannot be answered */ }
  },

  async execute(i) {
    const sub = i.options.getSubcommand();
    const settings = await db.getSettings(i.guild.id);
    const t = i18n.forLang(settings.language);
    const manage = i.memberPermissions.has(P.ManageGuild);
    const staff = isSupport(i.member, settings);

    // everything except `send` answers privately; `send` answers in the ticket for the customer to see
    if (sub !== 'send') await i.deferReply({ flags: ui.EPH });
    if (!(await premium.getPlan(i.guild.id)).premium) return ui.say(i, 'warn', t('premium.feature_locked'));
    const replies = settings.canned_replies ?? [];

    if (sub === 'list') {
      if (!staff && !manage) return ui.say(i, 'err', t('common.support_only'));
      return ui.say(i, 'info', replies.length ? replies.map((r) => `**${r.name}** — ${ui.safe(r.text).slice(0, 80)}`).join('\n') : t('reply.none'));
    }

    if (sub === 'add' || sub === 'remove') {
      if (!manage) return ui.say(i, 'err', t('common.need_manage'));
      const name = i.options.getString('name', true).trim().toLowerCase();
      if (sub === 'remove') {
        if (!replies.some((r) => r.name === name)) return ui.say(i, 'warn', t('reply.missing'));
        await db.setSetting(i.guild.id, 'canned_replies', replies.filter((r) => r.name !== name));
        return ui.say(i, 'ok', t('reply.removed', { name }));
      }
      if (!NAME_RE.test(name)) return ui.say(i, 'err', t('reply.bad_name'));
      const text = i.options.getString('text', true).trim();
      const others = replies.filter((r) => r.name !== name);
      if (others.length >= MAX_REPLIES) return ui.say(i, 'err', t('reply.max', { max: MAX_REPLIES }));
      await db.setSetting(i.guild.id, 'canned_replies', [...others, { name, text }]);
      return ui.say(i, 'ok', replies.length > others.length ? t('reply.updated', { name }) : t('reply.added', { name }));
    }

    // send
    if (!staff) return ui.say(i, 'err', t('common.support_only'));
    const ticket = await db.getTicketByChannel(i.channelId);
    if (!ticket || ticket.status !== 'open') return ui.say(i, 'err', t('note.in_ticket_only'));
    const reply = replies.find((r) => r.name === i.options.getString('name', true).trim().toLowerCase());
    if (!reply) return ui.say(i, 'warn', t('reply.missing'));
    db.touchTicket(i.channelId);
    return i.reply({
      components: [ui.box(await premium.brandColor(i.guild.id, settings), fill(reply.text, { customer: ticket.customer_id, staff: i.user.id }))],
      flags: ui.V2,
      allowedMentions: { users: [ticket.customer_id] },
    });
  },
};
