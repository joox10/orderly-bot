const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType, MessageFlags } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');

const MAX_BYTES = 8 * 1024 * 1024;
const EXT = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp' };

module.exports = {
  data: new SlashCommandBuilder()
    .setName('welcome-image')
    .setDescription('Optional image shown in the welcome message inside every new ticket')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addAttachmentOption((o) => o.setName('image').setDescription('Welcome image (PNG / JPG / GIF / WEBP, up to 8MB)'))
    .addBooleanOption((o) => o.setName('remove').setDescription('Remove the welcome image')),

  async execute(i) {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const t = await i18n.forGuild(i.guild.id);

    if (i.options.getBoolean('remove')) {
      await db.removeWelcomeImage(i.guild.id);
      return ui.say(i, 'ok', t('wimg.removed'));
    }
    const image = i.options.getAttachment('image');
    if (!image) return ui.say(i, 'err', t('wimg.err_none'));
    const ext = EXT[image.contentType?.split(';')[0]];
    if (!ext) return ui.say(i, 'err', t('wimg.err_type'));
    if (image.size > MAX_BYTES) return ui.say(i, 'err', t('wimg.err_size'));

    const res = await fetch(image.url);
    if (!res.ok) return ui.say(i, 'err', t('wimg.err_download'));
    await db.setWelcomeImage(i.guild.id, `welcome${ext}`, Buffer.from(await res.arrayBuffer()));
    return ui.say(i, 'ok', t('wimg.saved'));
  },
};
