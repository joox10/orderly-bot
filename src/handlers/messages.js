const db = require('../db');
const { enqueue } = require('../utils/queue');
const { handleProductMessage } = require('../features/productRoom');

module.exports = async function onMessage(message) {
  if (!message.guild || message.author.bot || message.webhookId || message.system) return;

  const room = await db.getRoom(message.channelId);
  if (!room) {
    db.touchTicket(message.channelId); // keeps "last activity" fresh for auto-close
    return;
  }
  // one job at a time per channel => posts stay in order
  await enqueue(message.channelId, () => handleProductMessage(message, room)).catch((e) =>
    console.error('[productRoom]', e),
  );
};
