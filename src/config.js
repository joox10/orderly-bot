require('dotenv').config();

const SUPPORT_URL = 'https://discord.gg/pWtsJxC4qH';

const { inviteUrl } = require('./invite');

module.exports = {
  SUPPORT_URL,
  inviteUrl,
  token: process.env.DISCORD_TOKEN,
  clientId: process.env.CLIENT_ID,
  devGuildId: process.env.DEV_GUILD_ID || null,
  mongoUri: process.env.MONGODB_URI,
  mongoDb: process.env.MONGODB_DB || 'orderly',
};
