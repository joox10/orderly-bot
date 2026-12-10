const {
  SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, InteractionContextType, MessageFlags,
} = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');
const premium = require('../premium');
const { E } = require('../emojis');
const { log } = require('../utils/logger');
const rooms = require('../features/rooms');

const CHANNEL_NEEDS = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.ManageMessages, P.ManageWebhooks, P.AttachFiles, P.EmbedLinks];
const EXT = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp' };
const MAX_LINE_BYTES = 8 * 1024 * 1024;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup-room')
    .setDescription('Set up a product room (new = draft with preview before enabling, existing = edit)')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addChannelOption((o) => o.setName('channel').setDescription('Product room')
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true))
    .addStringOption((o) => o.setName('mention').setDescription('Mention type under each post').setRequired(true)
      .addChoices(
        { name: 'Role(s) (set them in role)', value: 'role' },
        { name: '@everyone', value: 'everyone' },
        { name: '@here', value: 'here' },
        { name: 'No mention', value: 'none' },
      ))
    .addChannelOption((o) => o.setName('category').setDescription('Ticket category')
      .addChannelTypes(ChannelType.GuildCategory).setRequired(true))
    .addRoleOption((o) => o.setName('role').setDescription('First role (for a role mention)'))
    .addRoleOption((o) => o.setName('role2').setDescription('Second role (optional)'))
    .addRoleOption((o) => o.setName('role3').setDescription('Third role (optional)'))
    .addAttachmentOption((o) => o.setName('line').setDescription('Separator line image for this room only (optional)'))
    .addBooleanOption((o) => o.setName('clear_line').setDescription('Remove the room line and go back to the server line')),

  async execute(i) {
    await i.deferReply({ flags: MessageFlags.Ephemeral });

    const t = await i18n.forGuild(i.guild.id);
    const channel = i.options.getChannel('channel', true);
    const category = i.options.getChannel('category', true);
    const type = i.options.getString('mention', true);
    const roleList = ['role', 'role2', 'role3'].map((n) => i.options.getRole(n)).filter(Boolean);
    const roleIds = [...new Set(roleList.map((r) => r.id))];
    const lineFile = i.options.getAttachment('line');
    const me = i.guild.members.me;

    if (type === 'role' && !roleIds.length) return ui.say(i, 'err', t('room.setup.err_role_needed'));
    if (type !== 'role' && roleIds.length) return ui.say(i, 'err', t('room.setup.err_role_extra'));
    if (roleIds.includes(i.guild.id)) return ui.say(i, 'err', t('room.setup.err_everyone_role'));

    if (lineFile) {
      if (!EXT[lineFile.contentType?.split(';')[0]]) return ui.say(i, 'err', t('room.setup.err_line_type'));
      if (lineFile.size > MAX_LINE_BYTES) return ui.say(i, 'err', t('room.setup.err_line_size'));
    }

    // can the bot actually do its job here?
    const missingChannel = channel.permissionsFor(me).missing(CHANNEL_NEEDS);
    const needMentionAll = type === 'everyone' || type === 'here' || roleList.some((r) => !r.mentionable);
    if (needMentionAll && !channel.permissionsFor(me).has(P.MentionEveryone)) missingChannel.push('MentionEveryone');
    const missingCategory = category.permissionsFor(me).missing([P.ViewChannel, P.ManageChannels, P.ManageRoles]);
    if (missingChannel.length || missingCategory.length) {
      const lines = [];
      if (missingChannel.length) lines.push(t('room.setup.perm_channel', { id: channel.id, list: missingChannel.join('`, `') }));
      if (missingCategory.length) lines.push(t('room.setup.perm_category', { id: category.id, list: missingCategory.join('`, `') }));
      return ui.say(i, 'err', t('room.setup.err_perms', { lines: lines.join('\n') }));
    }

    const existing = await db.getRoom(channel.id);
    if (existing && existing.guild_id !== i.guild.id) return ui.say(i, 'err', t('room.setup.err_other_guild'));

    if (!existing) {
      const plan = await premium.getPlan(i.guild.id);
      if ((await db.listRooms(i.guild.id)).length >= plan.rooms) {
        return ui.say(i, 'err', t('premium.room_limit', { limit: plan.rooms, plan: t(`premium.plan_${plan.tier}`) }));
      }
    }

    await db.upsertRoom({
      channel_id: channel.id,
      guild_id: i.guild.id,
      mention_type: type,
      mention_role_ids: roleIds,
      category_id: category.id,
    });

    if (i.options.getBoolean('clear_line')) await db.removeRoomLine(channel.id);
    if (lineFile) {
      const res = await fetch(lineFile.url);
      if (!res.ok) return ui.say(i, 'err', t('room.setup.err_download'));
      await db.setRoomLine(channel.id, `line${EXT[lineFile.contentType.split(';')[0]]}`, Buffer.from(await res.arrayBuffer()));
    }

    // block @everyone/@here/role pings from members at the source (best effort)
    try {
      await channel.permissionOverwrites.edit(i.guild.roles.everyone, { MentionEveryone: false }, { reason: 'Product room: block mentions' });
      await channel.permissionOverwrites.edit(me, { MentionEveryone: true }, { reason: 'Product room: bot may mention' });
    } catch { /* the bot also deletes mentions itself */ }

    const room = await db.getRoom(channel.id);
    await log(i.guild, 'settings', 'brand', t('room.setup.log_title', { e: E.settings }),
      t('room.setup.log_body', {
        channel: channel.id, status: room.enabled ? t('room.setup.status_enabled') : t('room.setup.status_draft'), mention: rooms.mentionLabel(t, room), user: i.user.id,
      }));

    // existing rooms keep running; new ones wait for confirmation
    return rooms.sendPreview(i, room, { confirmable: !room.enabled });
  },
};
