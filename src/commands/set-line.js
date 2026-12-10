const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType, MessageFlags } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');

const MAX_BYTES = 8 * 1024 * 1024;
const EXT = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp' };

module.exports = {
  data: new SlashCommandBuilder()
    .setName('set-line')
    .setDescription('Set the automatic separator line image sent after every post')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addAttachmentOption((o) => o.setName('image').setDescription('Line image (PNG / JPG / GIF / WEBP, up to 8MB)'))
    .addBooleanOption((o) => o.setName('remove').setDescription('Remove the current line')),

  async execute(i) {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const t = await i18n.forGuild(i.guild.id);

    if (i.options.getBoolean('remove')) {
      await db.removeLineImage(i.guild.id);
      return ui.say(i, 'ok', t('cfg.line.removed'));
    }

    const image = i.options.getAttachment('image');
    if (!image) return ui.say(i, 'err', t('cfg.line.err_none'));
    const ext = EXT[image.contentType?.split(';')[0]];
    if (!ext) return ui.say(i, 'err', t('cfg.line.err_type'));
    if (image.size > MAX_BYTES) return ui.say(i, 'err', t('cfg.line.err_size'));

    // Download now (Discord attachment links expire) and keep our own copy in MongoDB.
    const res = await fetch(image.url);
    if (!res.ok) return ui.say(i, 'err', t('cfg.line.err_download'));
    await db.setLineImage(i.guild.id, `line${ext}`, Buffer.from(await res.arrayBuffer()));

    return ui.say(i, 'ok', t('cfg.line.saved'));
  },
};
