const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, InteractionContextType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');
const { log } = require('../utils/logger');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('remove-room')
    .setDescription('Remove a room from the product system')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addChannelOption((o) => o.setName('channel').setDescription('The room to remove from the system')
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true)),

  async execute(i) {
    const t = await i18n.forGuild(i.guild.id);
    const channel = i.options.getChannel('channel', true);
    const room = await db.getRoom(channel.id);
    if (!room || room.guild_id !== i.guild.id) return ui.say(i, 'warn', t('room.remove.err_not_enabled'));

    await db.deleteRoom(channel.id);

    // best effort cleanup: restore the mention permission and drop the webhook
    try {
      await channel.permissionOverwrites.edit(i.guild.roles.everyone, { MentionEveryone: null });
      await channel.permissionOverwrites.edit(i.guild.members.me, { MentionEveryone: null });
    } catch { /* ignore */ }
    if (room.webhook_id) {
      try {
        const hooks = await channel.fetchWebhooks();
        await hooks.get(room.webhook_id)?.delete('Room removed');
      } catch { /* ignore */ }
    }

    await ui.say(i, 'ok', t('room.remove.done', { channel: channel.id }));
    await log(i.guild, 'settings', 'warn', t('room.remove.log_title'), t('room.remove.log_body', { channel: channel.id, user: i.user.id }));
  },
};
