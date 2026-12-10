const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType, MessageFlags } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');
const premium = require('../premium');
const { SUPPORT_URL } = require('../config');

const DAY = 86_400_000;

const until = (t, expiresAt) => (expiresAt ? t('premium.until_date', { ts: Math.floor(expiresAt / 1000) }) : t('premium.until_forever'));

module.exports = {
  data: new SlashCommandBuilder()
    .setName('premium')
    .setDescription('Show this server\'s plan and limits')
    .setDefaultMemberPermissions(P.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((s) => s.setName('status').setDescription('Show this server\'s plan and limits'))
    .addSubcommand((s) => s.setName('grant').setDescription('Bot owner only: give a server Premium')
      .addStringOption((o) => o.setName('server').setDescription('Server ID').setRequired(true))
      .addIntegerOption((o) => o.setName('days').setDescription('Days to add (leave empty = no expiry)').setMinValue(1).setMaxValue(3650))
      .addStringOption((o) => o.setName('note').setDescription('Private note (who paid, why...)').setMaxLength(200)))
    .addSubcommand((s) => s.setName('revoke').setDescription('Bot owner only: remove Premium from a server')
      .addStringOption((o) => o.setName('server').setDescription('Server ID').setRequired(true)))
    .addSubcommand((s) => s.setName('list').setDescription('Bot owner only: list Premium servers')),

  async execute(i) {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const t = await i18n.forGuild(i.guild.id);
    const sub = i.options.getSubcommand();

    if (sub === 'status') {
      const plan = await premium.getPlan(i.guild.id);
      const used = (await db.listRooms(i.guild.id)).length;
      const settings = await db.getSettings(i.guild.id);
      const head = plan.premium
        ? t('premium.status_premium', { until: until(t, plan.expires_at) })
        : t('premium.status_free');
      const limits = t('premium.limits', {
        used, rooms: plan.rooms,
        tickets: await premium.ticketLimit(i.guild.id, settings),
        transcripts: plan.transcriptDays ? t('premium.transcripts_days', { days: plan.transcriptDays }) : t('premium.transcripts_forever'),
      });
      return ui.sayBox(i, plan.premium ? ui.COLORS.brand : ui.COLORS.ok,
        t('premium.title'), head, limits,
        ...(plan.premium ? [] : [t('premium.upsell', { url: SUPPORT_URL })]));
    }

    // everything below is for the bot owner only
    if (!(await premium.isBotOwner(i.client, i.user.id))) return ui.say(i, 'err', t('premium.owner_only'));

    if (sub === 'list') {
      const rows = await db.listPremium();
      if (!rows.length) return ui.say(i, 'warn', t('premium.list_empty'));
      const now = Date.now();
      const lines = rows.slice(0, 40).map((r) => {
        const expired = r.expires_at && r.expires_at <= now;
        return t('premium.list_line', {
          id: r._id, until: expired ? t('premium.expired') : until(t, r.expires_at), note: r.note ? ` — ${r.note}` : '',
        });
      });
      return ui.sayBox(i, ui.COLORS.brand, t('premium.title'), lines.join('\n'));
    }

    const id = i.options.getString('server', true).trim();
    if (!/^\d{15,22}$/.test(id)) return ui.say(i, 'err', t('premium.bad_id'));

    if (sub === 'revoke') {
      const removed = await db.clearPremium(id);
      return ui.say(i, removed ? 'ok' : 'warn', t(removed ? 'premium.revoke_ok' : 'premium.revoke_none', { id }));
    }

    // grant: with days, extends from the current expiry when the server is already Premium
    const days = i.options.getInteger('days');
    const note = i.options.getString('note');
    const current = await db.getPremium(id);
    const now = Date.now();
    const alreadyForever = current && current.expires_at == null;
    let expiresAt = null;
    if (days) {
      const base = current?.expires_at && current.expires_at > now ? current.expires_at : now;
      expiresAt = base + days * DAY;
    }
    if (alreadyForever && days) expiresAt = null; // never shorten a lifetime plan by accident
    await db.setPremium(id, { expiresAt, by: i.user.id, note: note ?? current?.note ?? null });
    return ui.say(i, 'ok', t('premium.grant_ok', { id, until: until(t, expiresAt) }));
  },
};
