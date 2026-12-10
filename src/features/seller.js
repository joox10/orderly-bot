// "Sold" button: the post's author (or support) marks it sold.
const db = require('../db');
const ui = require('../utils/ui');
const { E } = require('../emojis');
const { log } = require('../utils/logger');
const { isSupport } = require('../utils/perms');
const alerts = require('../utils/alerts');
const i18n = require('../i18n');

async function onSoldButton(i) {
  const t = await i18n.forGuild(i.guild.id);
  const post = await db.getPost(i.message.id);
  if (!post) return ui.say(i, 'err', t('seller.not_registered'));
  const settings = await db.getSettings(i.guild.id);
  if (i.user.id !== post.author_id && !isSupport(i.member, settings)) {
    return ui.say(i, 'err', t('seller.not_allowed'));
  }
  if (!(await db.markPostSold(post._id, i.user.id))) return ui.say(i, 'warn', t('seller.already_sold'));

  // the buttons live on this message: rebuild them with Order/Sold disabled
  try {
    const { components } = i.message;
    const patched = JSON.parse(JSON.stringify(components.map((c) => c.toJSON())));
    const disable = (node) => {
      if (node.type === 2 && ['order', 'sold'].includes(node.custom_id)) node.disabled = true;
      (node.components ?? []).forEach(disable);
    };
    patched.forEach(disable);
    await i.update({ components: patched });
  } catch (e) {
    console.error('[sold] update failed:', e.message);
    await ui.say(i, 'ok', t('seller.marked')).catch(() => {});
  }

  // the separator line message becomes a "sold" marker
  if (post.line_message_id) {
    try {
      const ch = await i.guild.channels.fetch(post.channel_id);
      const line = await ch.messages.fetch(post.line_message_id);
      if (!line.attachments.size) await line.edit({ content: `-# ${E.sold} **${t('seller.marker')}**`, allowedMentions: { parse: [] } });
    } catch (e) {
      await alerts.reportFailure({ guild: i.guild, permission: 'Manage Messages / View Channel', action: 'Editing the separator line message to "Sold"', error: e });
    }
  }
  await log(i.guild, 'posts', 'ok', `## ${E.sold} ${t('seller.log_title')}`,
    t('seller.log_body', { author: post.author_id, by: i.user.id, channel: post.channel_id }));
}

module.exports = { onSoldButton };
