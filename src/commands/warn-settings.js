const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType, MessageFlags } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const { E } = require('../emojis');
const { log } = require('../utils/logger');
const { MAX_TIMEOUT_MIN } = require('../features/warnings');
const i18n = require('../i18n');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('warn-settings')
    .setDescription('Warning system settings (no options = show current)')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addIntegerOption((o) => o.setName('max').setDescription('Max warnings before the action').setMinValue(1).setMaxValue(20))
    .addIntegerOption((o) => o.setName('days').setDescription('Warning duration in days before it expires').setMinValue(1).setMaxValue(365))
    .addStringOption((o) => o.setName('action').setDescription('Action when the limit is reached')
      .addChoices({ name: 'Timeout', value: 'timeout' }, { name: 'Remove a specific role', value: 'remove_role' }))
    .addIntegerOption((o) => o.setName('timeout_minutes').setDescription('Timeout duration in minutes').setMinValue(1).setMaxValue(MAX_TIMEOUT_MIN))
    .addRoleOption((o) => o.setName('remove_role').setDescription('Role removed when the limit is reached'))
    .addIntegerOption((o) => o.setName('report_cooldown').setDescription('Seconds to wait between reports by the same member').setMinValue(0).setMaxValue(3600))
    .addChannelOption((o) => o.setName('reports_channel').setDescription('Reports log channel').addChannelTypes(0, 5)),

  async execute(i) {
    const t = await i18n.forGuild(i.guild.id);
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const changes = [];
    const set = async (key, value, label) => { await db.setSetting(i.guild.id, key, value); changes.push(label); };

    const max = i.options.getInteger('max');
    const days = i.options.getInteger('days');
    const action = i.options.getString('action');
    const mins = i.options.getInteger('timeout_minutes');
    const role = i.options.getRole('remove_role');
    const cd = i.options.getInteger('report_cooldown');
    const ch = i.options.getChannel('reports_channel');

    if (max != null) await set('warn_max', max, t('warn.set_max', { max }));
    if (days != null) await set('warn_days', days, t('warn.set_days', { days }));
    if (action) await set('warn_action', action, t('warn.set_action', { action: action === 'timeout' ? t('warn.act_name_timeout') : t('warn.act_name_role') }));
    if (mins != null) await set('warn_timeout_minutes', mins, t('warn.set_timeout', { mins }));
    if (role) await set('warn_remove_role_id', role.id, t('warn.set_role', { role: role.name }));
    if (cd != null) await set('report_cooldown', cd, t('warn.set_cooldown', { cd }));
    if (ch) {
      const cur = (await db.getSettings(i.guild.id)).log_channels ?? {};
      await set('log_channels', { ...cur, reports: ch.id }, t('warn.set_channel', { channel: ch.name }));
    }

    const s = await db.getSettings(i.guild.id);
    if (changes.length) await log(i.guild, 'settings', 'brand', `## ${E.settings} ${t('warn.settings_changed_title')}`, `${changes.join('\n')}\n${t('warn.l_by')} <@${i.user.id}>`);

    const warnRoles = (s.warn_roles ?? []).map((id) => `<@&${id}>`).join(' ') || '—';
    return i.editReply({
      components: [ui.box(ui.COLORS.brand,
        `## ${E.shield} ${t('warn.settings_title')}`,
        [
          `${t('warn.v_max')} ${s.warn_max}`,
          `${t('warn.v_days')} ${t('warn.v_days_val', { days: s.warn_days })}`,
          `${t('warn.v_action')} ${s.warn_action === 'remove_role' ? t('warn.v_action_role', { role: s.warn_remove_role_id ? `<@&${s.warn_remove_role_id}>` : t('warn.v_role_unset') }) : t('warn.v_action_timeout', { minutes: s.warn_timeout_minutes })}`,
          `${t('warn.v_cooldown')} ${t('warn.v_cooldown_val', { sec: s.report_cooldown })}`,
          `${t('warn.v_channel')} ${s.log_channels?.reports ? `<#${s.log_channels.reports}>` : s.logs_channel_id ? t('warn.v_channel_default', { channel: `<#${s.logs_channel_id}>` }) : '—'}`,
          `${t('warn.v_roles')} ${warnRoles} ${t('warn.v_plus_admin')}`,
        ].join('\n'),
        changes.length ? `---\n` : '---',
        changes.length ? `${E.ok} ${t('warn.changed')}\n${changes.join('\n')}` : t('warn.hint_options')),
      ],
      flags: ui.V2, allowedMentions: { parse: [] },
    });
  },
};
