const {
  SlashCommandBuilder, InteractionContextType, AttachmentBuilder, ContainerBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder,
} = require('discord.js');
const db = require('../db');
const premium = require('../premium');
const ui = require('../utils/ui');
const i18n = require('../i18n');
const { E } = require('../emojis');
const { sellerCard } = require('../utils/card');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('seller')
    .setDescription('Seller card: posts, sales, rating')
    .setContexts(InteractionContextType.Guild)
    .addUserOption((o) => o.setName('user').setDescription('The seller (default: you)')),

  async execute(i) {
    await i.deferReply(); // public: visible to everyone
    const t = await i18n.forGuild(i.guild.id);
    const settings = await db.getSettings(i.guild.id);
    const accent = await premium.brandColor(i.guild.id, settings);
    const themed = (await premium.getPlan(i.guild.id)).cardThemes;
    const theme = themed ? settings.card_theme ?? 'default' : 'default';
    const user = i.options.getUser('user') ?? i.user;
    const s = await db.sellerStats(i.guild.id, user.id);
    const isVerified = settings.verified_sellers?.includes(user.id) ?? false;
    const reps = await db.repCount(i.guild.id, user.id);
    const member = await i.guild.members.fetch(user.id).catch(() => null);
    const name = member?.displayName ?? user.globalName ?? user.username;

    // 1) the card as an image (falls back to text if the image cannot be made)
    try {
      const res = await fetch(user.displayAvatarURL({ extension: 'png', size: 256, forceStatic: true })).catch(() => null);
      const avatar = res?.ok ? Buffer.from(await res.arrayBuffer()) : null;
      const png = await sellerCard({
        name,
        avatar,
        verified: isVerified,
        theme: theme === 'brand' ? 'default' : theme,
        accent: theme === 'brand' ? `#${accent.toString(16).padStart(6, '0')}` : null,
        stats: { reps, posts: s.posts, sold: s.sold, orders: s.orders, completed: s.completed, avg: s.rating.avg, n: s.rating.n },
        // the card image is always English, whatever the server language is
        labels: { role: 'SELLER', posts: 'Posts', sold: 'Sold', orders: 'Orders', completed: 'Completed', reps: 'Reps', noRating: 'No ratings yet', ratings: 'ratings' },
      });
      if (png) {
        const container = new ContainerBuilder().setAccentColor(accent)
          .addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL('attachment://seller.png')))
          .addTextDisplayComponents(ui.text(`${E.seller} <@${user.id}>`));
        return await i.editReply({
          components: [container],
          files: [new AttachmentBuilder(png, { name: 'seller.png' })],
          flags: ui.V2,
          allowedMentions: { parse: [] },
        });
      }
    } catch (e) {
      console.error('[seller card]', e.message);
    }

    // 2) text fallback
    return ui.sayPublic(i, accent, `## ${E.seller} ${t('seller.title', { user: user.id })}`,
      [
        t('seller.posts', { n: s.posts }),
        t('seller.reps', { n: reps }),
        t('seller.sold', { n: s.sold }),
        t('seller.orders', { n: s.orders, completed: s.completed }),
        s.rating.avg != null
          ? t('seller.rating', { stars: ui.stars(Math.round(s.rating.avg)), avg: s.rating.avg.toFixed(1), n: s.rating.n })
          : t('seller.rating_none'),
      ].join('\n'));
  },
};
