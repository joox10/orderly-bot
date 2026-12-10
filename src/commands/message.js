const {
  SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType, MessageFlags,
  ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder,
} = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const { E } = require('../emojis');
const { log } = require('../utils/logger');
const messages = require('../utils/messages');
const i18n = require('../i18n');

// Discord has no Arabic command locale: choice names are English.
const choices = Object.keys(messages.TYPES).map((value) => ({ name: messages.label('en', value), value }));

module.exports = {
  data: new SlashCommandBuilder()
    .setName('message')
    .setDescription('Customize bot messages (ticket welcome, mention warning, rating request)')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((c) => c.setName('edit').setDescription('Edit a message')
      .addStringOption((o) => o.setName('type').setDescription('The message').setRequired(true).addChoices(...choices)))
    .addSubcommand((c) => c.setName('reset').setDescription('Reset a message to default')
      .addStringOption((o) => o.setName('type').setDescription('The message').setRequired(true).addChoices(...choices)))
    .addSubcommand((c) => c.setName('show').setDescription('Show current messages and available variables')),

  async execute(i) {
    const sub = i.options.getSubcommand();
    const settings = await db.getSettings(i.guild.id);
    const t = i18n.forLang(settings.language);

    if (sub === 'edit') {
      const type = i.options.getString('type', true);
      const def = messages.TYPES[type];
      const modal = new ModalBuilder().setCustomId(`msg_modal:${type}`).setTitle(messages.label(t.lang, type).slice(0, 45))
        .addComponents(new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('text').setLabel(t('cmdmsg.vars_label', { vars: def.vars.join(' ') }).slice(0, 45))
            .setStyle(TextInputStyle.Paragraph).setMaxLength(messages.MAX_LENGTH).setRequired(true)
            .setValue(messages.template(settings, type).slice(0, messages.MAX_LENGTH))));
      return i.showModal(modal);
    }

    await i.deferReply({ flags: MessageFlags.Ephemeral });
    if (sub === 'reset') {
      const type = i.options.getString('type', true);
      const { [type]: _drop, ...rest } = settings.messages ?? {};
      await db.setSetting(i.guild.id, 'messages', rest);
      await log(i.guild, 'settings', 'brand', `## ${E.settings} ${t('cmdmsg.log_reset_title')}`, t('cmdmsg.log_body', { label: messages.label(t.lang, type), by: i.user.id }));
      return ui.say(i, 'ok', t('cmdmsg.reset_done'));
    }
    const parts = Object.entries(messages.TYPES).map(([k, def]) =>
      `### ${messages.label(t.lang, k)}${settings.messages?.[k] ? t('cmdmsg.custom_tag') : ''}\n${t('cmdmsg.vars_line', { vars: def.vars.join(' ') })}\n${ui.safe(messages.template(settings, k))}`);
    return i.editReply({ components: [ui.box(ui.COLORS.brand, `## ${E.settings} ${t('cmdmsg.show_title')}`, '---', ...parts)], flags: ui.V2, allowedMentions: { parse: [] } });
  },

  async onModal(i) {
    const type = i.customId.split(':')[1];
    const settings = await db.getSettings(i.guild.id);
    const t = i18n.forLang(settings.language);
    if (!messages.TYPES[type]) return ui.say(i, 'err', t('cmdmsg.unknown_type'));
    if (!i.memberPermissions.has(P.ManageGuild)) return ui.say(i, 'err', t('common.need_manage'));
    await db.setSetting(i.guild.id, 'messages', { ...(settings.messages ?? {}), [type]: i.fields.getTextInputValue('text').trim() });
    await log(i.guild, 'settings', 'brand', `## ${E.settings} ${t('cmdmsg.log_edited_title')}`, t('cmdmsg.log_body', { label: messages.label(t.lang, type), by: i.user.id }));
    return ui.say(i, 'ok', t('cmdmsg.saved'));
  },
};
