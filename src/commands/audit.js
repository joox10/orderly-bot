const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');
const premium = require('../premium');

const PAGE = 10;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('audit')
    .setDescription('Premium: who changed which setting, newest first')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addUserOption((o) => o.setName('user').setDescription('Only changes made by this person'))
    .addIntegerOption((o) => o.setName('page').setDescription('Page number (10 entries per page)').setMinValue(1).setMaxValue(500)),

  async execute(i) {
    await i.deferReply({ flags: ui.EPH });
    const t = await i18n.forGuild(i.guild.id);
    if (!(await premium.getPlan(i.guild.id)).premium) return ui.say(i, 'warn', t('premium.feature_locked'));

    const user = i.options.getUser('user');
    const page = i.options.getInteger('page') ?? 1;
    const { rows, total } = await db.listAudit(i.guild.id, { userId: user?.id ?? null, skip: (page - 1) * PAGE, limit: PAGE });
    if (!rows.length) return ui.say(i, 'info', total ? t('audit.no_such_page') : t('audit.empty'));

    const lines = rows.map((r) => `<t:${Math.floor(r.at / 1000)}:d> <t:${Math.floor(r.at / 1000)}:t> · <@${r.user_id}> · \`${r.command}\`${r.detail ? `\n-# ${r.detail}` : ''}`);
    const pages = Math.ceil(total / PAGE);
    return i.editReply({
      components: [ui.box(await premium.brandColor(i.guild.id, await db.getSettings(i.guild.id)),
        `## 🧾 ${t('audit.title')}`, lines.join('\n'), '---', `-# ${t('audit.footer', { page, pages, total })}`)],
      flags: ui.V2, allowedMentions: { parse: [] },
    });
  },
};
