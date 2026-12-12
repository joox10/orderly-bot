const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const { E } = require('../emojis');
const { log } = require('../utils/logger');
const i18n = require('../i18n');
const premium = require('../premium');

/** "#1E5AFF", "1e5aff" or "#15f" -> 0x1E5AFF, else null. */
function parseHex(raw) {
  let h = String(raw).trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(h)) h = h.split('').map((c) => c + c).join('');
  return /^[0-9a-f]{6}$/i.test(h) ? parseInt(h, 16) : null;
}

module.exports = {
  parseHex,
  data: new SlashCommandBuilder()
    .setName('set-color')
    .setDescription('Premium: accent colour of your ticket panels, seller cards and stats')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((s) => s.setName('set').setDescription('Pick a colour')
      .addStringOption((o) => o.setName('hex').setDescription('Hex colour, e.g. #1E5AFF').setRequired(true).setMaxLength(7)))
    .addSubcommand((s) => s.setName('reset').setDescription('Back to the default Orderly blue')),

  async execute(i) {
    await i.deferReply({ flags: ui.EPH });
    const t = await i18n.forGuild(i.guild.id);
    const plan = await premium.getPlan(i.guild.id);
    if (!plan.customColor) return ui.say(i, 'warn', t('premium.feature_locked'));

    const reset = i.options.getSubcommand() === 'reset';
    const color = reset ? null : parseHex(i.options.getString('hex', true));
    if (!reset && color === null) return ui.say(i, 'err', t('color.bad_hex'));

    await db.setSetting(i.guild.id, 'brand_color', color);
    await log(i.guild, 'settings', 'brand', `## ${E.settings} ${t('color.log_title')}`, t('color.log_body', { value: color === null ? t('color.default') : `#${color.toString(16).padStart(6, '0').toUpperCase()}`, by: i.user.id }));
    // the answer itself is shown in the new colour, so the admin sees the result right away
    return i.editReply({
      components: [ui.box(color ?? premium.DEFAULT_BRAND, reset ? t('color.reset_done') : t('color.saved', { value: `#${color.toString(16).padStart(6, '0').toUpperCase()}` }))],
      flags: ui.V2, allowedMentions: { parse: [] },
    });
  },
};
