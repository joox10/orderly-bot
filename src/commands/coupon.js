const { SlashCommandBuilder, PermissionFlagsBits: P, InteractionContextType } = require('discord.js');
const db = require('../db');
const ui = require('../utils/ui');
const i18n = require('../i18n');
const premium = require('../premium');

const MAX_COUPONS = 25;
const CODE_RE = /^[A-Z0-9_-]{3,20}$/;
const normalize = (s) => String(s).trim().toUpperCase();

module.exports = {
  normalize,
  CODE_RE,
  data: new SlashCommandBuilder()
    .setName('coupon')
    .setDescription('Premium: discount codes that customers apply inside their order ticket')
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((s) => s.setName('create').setDescription('Create a coupon (Manage Server)')
      .addStringOption((o) => o.setName('code').setDescription('3-20 letters or numbers, e.g. WELCOME10').setMaxLength(20).setRequired(true))
      .addIntegerOption((o) => o.setName('percent').setDescription('Discount percent').setMinValue(1).setMaxValue(90).setRequired(true))
      .addIntegerOption((o) => o.setName('uses').setDescription('Total uses allowed (default: unlimited)').setMinValue(1).setMaxValue(10000))
      .addIntegerOption((o) => o.setName('days').setDescription('Valid for how many days (default: forever)').setMinValue(1).setMaxValue(365)))
    .addSubcommand((s) => s.setName('remove').setDescription('Delete a coupon (Manage Server)')
      .addStringOption((o) => o.setName('code').setDescription('Coupon code').setRequired(true)))
    .addSubcommand((s) => s.setName('list').setDescription('Show the coupons (Manage Server)'))
    .addSubcommand((s) => s.setName('apply').setDescription('Use a coupon code in your order ticket')
      .addStringOption((o) => o.setName('code').setDescription('Your code').setRequired(true))),

  async execute(i) {
    const sub = i.options.getSubcommand();
    await i.deferReply({ flags: ui.EPH }); // the public notice for `apply` is sent into the ticket separately
    const settings = await db.getSettings(i.guild.id);
    const t = i18n.forLang(settings.language);
    if (!(await premium.getPlan(i.guild.id)).coupons) return ui.say(i, 'warn', t('premium.feature_locked'));
    const code = normalize(i.options.getString('code') ?? '');

    if (sub === 'apply') {
      const ticket = await db.getTicketByChannel(i.channelId);
      if (!ticket || ticket.status !== 'open' || ticket.customer_id !== i.user.id) return ui.say(i, 'err', t('coupon.ticket_only'));
      const c = await db.redeemCoupon(i.guild.id, code, i.user.id);
      if (!c) return ui.say(i, 'warn', t('coupon.invalid'));
      await i.channel.send({
        components: [ui.box(await premium.brandColor(i.guild.id, settings), t('coupon.applied', { user: i.user.id, code: c.code, percent: c.percent }))],
        flags: ui.V2, allowedMentions: { parse: [] },
      }).catch(() => {});
      return ui.say(i, 'ok', t('coupon.done', { percent: c.percent }));
    }

    if (!i.memberPermissions.has(P.ManageGuild)) return ui.say(i, 'err', t('common.need_manage'));

    if (sub === 'list') {
      const rows = await db.listCoupons(i.guild.id);
      if (!rows.length) return ui.say(i, 'info', t('coupon.none'));
      return ui.say(i, 'info', rows.map((c) => t('coupon.row', {
        code: c.code, percent: c.percent, used: c.used_by.length,
        cap: c.max_uses ? `/${c.max_uses}` : '',
        until: c.expires_at ? ` · <t:${Math.floor(c.expires_at / 1000)}:d>` : '',
      })).join('\n'));
    }

    if (sub === 'remove') {
      const removed = await db.removeCoupon(i.guild.id, code);
      return removed ? ui.say(i, 'ok', t('coupon.removed', { code })) : ui.say(i, 'warn', t('coupon.missing'));
    }

    // create
    if (!CODE_RE.test(code)) return ui.say(i, 'err', t('coupon.bad_code'));
    if ((await db.listCoupons(i.guild.id)).length >= MAX_COUPONS) return ui.say(i, 'err', t('coupon.max', { max: MAX_COUPONS }));
    const percent = i.options.getInteger('percent', true);
    const uses = i.options.getInteger('uses');
    const days = i.options.getInteger('days');
    const expires = days ? Date.now() + days * 86_400_000 : null;
    const ok = await db.addCoupon(i.guild.id, { code, percent, max_uses: uses ?? null, expires_at: expires, created_by: i.user.id });
    if (!ok) return ui.say(i, 'err', t('coupon.exists'));
    const limits = (uses ? t('coupon.limit_uses', { n: uses }) : '') + (expires ? t('coupon.limit_until', { ts: Math.floor(expires / 1000) }) : '');
    return ui.say(i, 'ok', t('coupon.created', { code, percent, limits }));
  },
};
