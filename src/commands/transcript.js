const { SlashCommandBuilder, InteractionContextType, MessageFlags, AttachmentBuilder } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const { isSupport } = require('../utils/perms');
const { PermissionFlagsBits: P } = require('discord.js');
const i18n = require('../i18n');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('transcript')
    .setDescription('Fetch a ticket transcript by its code (e.g. TR-AB12-CD34)')
    .setContexts(InteractionContextType.Guild)
    .addStringOption((o) => o.setName('code').setDescription('Ticket code').setRequired(true)),

  async execute(i) {
    const settings = await db.getSettings(i.guild.id);
    const l = i18n.forLang(settings.language);
    if (!isSupport(i.member, settings) && !i.memberPermissions.has(P.ManageGuild)) {
      return ui.say(i, 'err', l('common.staff_only'));
    }
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const code = i.options.getString('code', true).trim().toUpperCase();
    const t = await db.getTranscript(code);
    if (!t || t.guild_id !== i.guild.id) return ui.say(i, 'err', l('tr.not_found'));
    return i.editReply({ content: l('tr.msg', { code, id: t.ticket_id }), files: [new AttachmentBuilder(t.buffer, { name: t.name })] });
  },
};
