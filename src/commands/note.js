const { SlashCommandBuilder, InteractionContextType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const { isSupport } = require('../utils/perms');
const i18n = require('../i18n');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('note')
    .setDescription('Internal ticket notes (support only, the customer cannot see them)')
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((c) => c.setName('add').setDescription('Add a note')
      .addStringOption((o) => o.setName('text').setDescription('The note').setMaxLength(500).setRequired(true)))
    .addSubcommand((c) => c.setName('list').setDescription("Show the ticket's notes")),

  async execute(i) {
    const settings = await db.getSettings(i.guild.id);
    const t = i18n.forLang(settings.language);
    if (!isSupport(i.member, settings)) return ui.say(i, 'err', t('common.support_only'));
    const ticket = await db.getTicketByChannel(i.channelId);
    if (!ticket || ticket.status !== 'open') return ui.say(i, 'err', t('note.in_ticket_only'));
    if (i.options.getSubcommand() === 'add') {
      const n = await db.addNote(ticket.id, { by: i.user.id, text: i.options.getString('text', true), at: Date.now() });
      return ui.say(i, 'ok', t('note.added', { n }));
    }
    const notes = ticket.notes ?? [];
    return ui.say(i, 'info', notes.length ? notes.map((n, k) => `**${k + 1}.** <@${n.by}>: ${ui.safe(n.text)}`).join('\n') : t('note.none'));
  },
};
