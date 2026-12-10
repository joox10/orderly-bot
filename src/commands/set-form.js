const {
  SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType,
  ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder,
} = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const { E } = require('../emojis');
const { log } = require('../utils/logger');
const i18n = require('../i18n');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('set-form')
    .setDescription('Order form questions (shown to the customer before an order ticket opens, up to 5). Empty = no form')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild),

  async execute(i) {
    const settings = await db.getSettings(i.guild.id);
    const t = i18n.forLang(settings.language);
    const current = settings.form_questions ?? [];
    const modal = new ModalBuilder().setCustomId('setform_modal').setTitle(t('form.modal_title'));
    for (let n = 0; n < 5; n += 1) {
      const input = new TextInputBuilder().setCustomId(`q${n}`).setLabel(t('form.question_label', { n: n + 1 })).setStyle(TextInputStyle.Short)
        .setRequired(false).setMaxLength(45);
      if (current[n]) input.setValue(current[n]);
      modal.addComponents(new ActionRowBuilder().addComponents(input));
    }
    return i.showModal(modal);
  },

  async onModal(i) {
    const t = await i18n.forGuild(i.guild.id);
    if (!i.memberPermissions.has(P.ManageGuild)) return ui.say(i, 'err', t('common.need_manage'));
    const questions = [0, 1, 2, 3, 4].map((n) => i.fields.getTextInputValue(`q${n}`).trim()).filter(Boolean);
    await db.setSetting(i.guild.id, 'form_questions', questions);
    await log(i.guild, 'settings', 'brand', `## ${E.form} ${t('form.log_title')}`, t('form.log_body', { count: questions.length, by: i.user.id }));
    return ui.say(i, 'ok', questions.length ? t('form.saved', { count: questions.length }) : t('form.disabled'));
  },
};
