const {
  SlashCommandBuilder, InteractionContextType, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, MessageFlags,
} = require('discord.js');
const cfg = require('../config');
const ui = require('../utils/ui');
const i18n = require('../i18n');

const SECTIONS = ['overview', 'rooms', 'protection', 'warnings', 'tickets', 'logs', 'general'];

/** The public help message for one section, with the section picker inside the container. */
function helpView(t, section = 'overview', clientId = null) {
  const current = SECTIONS.includes(section) ? section : 'overview';
  const menu = new StringSelectMenuBuilder()
    .setCustomId('help:menu')
    .setPlaceholder(t('help.placeholder'))
    .addOptions(SECTIONS.map((s) => ({
      label: t(`help.s.${s}`), description: t(`help.d.${s}`), value: s, default: s === current,
    })));
  const box = ui.box(ui.COLORS.brand,
    t('help.title'),
    `### ${t(`help.s.${current}`)}\n${t(`help.${current}`)}`,
    '---',
    t('help.pick'),
    t('help.footer'));
  box.addActionRowComponents(new ActionRowBuilder().addComponents(menu));
  const links = [new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(t('help.btn.support')).setURL(cfg.SUPPORT_URL)];
  if (clientId) links.push(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(t('help.btn.invite')).setURL(cfg.inviteUrl(clientId)));
  box.addActionRowComponents(new ActionRowBuilder().addComponents(links));
  return { components: [box], flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] } };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('Show everything the bot can do')
    .setContexts(InteractionContextType.Guild),

  helpView,

  async execute(i) {
    const t = await i18n.forGuild(i.guild.id);
    return i.reply(helpView(t, 'overview', i.client?.user?.id)); // public: everyone sees it
  },

  async onMenu(i) {
    const t = await i18n.forGuild(i.guildId);
    return i.update(helpView(t, i.values[0], i.client?.user?.id));
  },
};
