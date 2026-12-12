const {
  SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType,
  ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder,
} = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const { E } = require('../emojis');
const { log } = require('../utils/logger');
const i18n = require('../i18n');
const premium = require('../premium');

const MAX_METHODS = 10;
const MAX_LEN = 25;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('set-payments')
    .setDescription('Premium: payment methods customers pick from in the order form (one per line, up to 10)')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild),

  async execute(i) {
    const t = await i18n.forGuild(i.guild.id);
    const plan = await premium.getPlan(i.guild.id);
    if (!plan.paymentMenu) return ui.say(i, 'warn', t('premium.feature_locked'));
    const settings = await db.getSettings(i.guild.id);
    const input = new TextInputBuilder().setCustomId('methods').setLabel(t('payments.input_label')).setStyle(TextInputStyle.Paragraph)
      .setRequired(false).setMaxLength(400).setPlaceholder(t('payments.input_placeholder'));
    if ((settings.payment_methods ?? []).length) input.setValue(settings.payment_methods.join('\n'));
    return i.showModal(new ModalBuilder().setCustomId('setpay_modal').setTitle(t('payments.modal_title')).addComponents(new ActionRowBuilder().addComponents(input)));
  },

  async onModal(i) {
    const t = await i18n.forGuild(i.guild.id);
    if (!i.memberPermissions.has(P.ManageGuild)) return ui.say(i, 'err', t('common.need_manage'));
    const plan = await premium.getPlan(i.guild.id);
    if (!plan.paymentMenu) return ui.say(i, 'warn', t('premium.feature_locked'));
    const lines = i.fields.getTextInputValue('methods').split('\n').map((s) => s.trim()).filter(Boolean);
    const methods = [...new Set(lines)];
    if (methods.length > MAX_METHODS) return ui.say(i, 'err', t('payments.too_many', { max: MAX_METHODS }));
    if (methods.some((m) => m.length > MAX_LEN)) return ui.say(i, 'err', t('payments.too_long', { max: MAX_LEN }));
    await db.setSetting(i.guild.id, 'payment_methods', methods);
    await log(i.guild, 'settings', 'brand', `## ${E.form} ${t('payments.log_title')}`, t('payments.log_body', { count: methods.length, by: i.user.id }));
    return ui.say(i, 'ok', methods.length ? t('payments.saved', { count: methods.length }) : t('payments.disabled'));
  },
};
