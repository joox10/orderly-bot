// Entry point: node dashboard/server.js
// Env: DISCORD_TOKEN, CLIENT_ID, DISCORD_CLIENT_SECRET, MONGODB_URI, MONGODB_DB (optional),
//      DASHBOARD_URL (public https address, no trailing slash), PORT (optional)
require('dotenv').config();
const { REST, Routes } = require('discord.js');
const cfg = require('../src/config');
const db = require('../src/db');
const premium = require('../src/premium');
const { createApp } = require('./app');

const need = ['DISCORD_TOKEN', 'CLIENT_ID', 'DISCORD_CLIENT_SECRET', 'MONGODB_URI', 'DASHBOARD_URL'];
const missing = need.filter((k) => !process.env[k]);
if (missing.length) { console.error('Missing env:', missing.join(', ')); process.exit(1); }

const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
const API = 'https://discord.com/api/v10';

const discord = {
  async exchangeCode(code, redirectUri) {
    const r = await fetch(`${API}/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.CLIENT_ID, client_secret: process.env.DISCORD_CLIENT_SECRET,
        grant_type: 'authorization_code', code, redirect_uri: redirectUri,
      }),
    });
    return r.ok ? (await r.json()).access_token : null;
  },
  userMe: async (token) => (await fetch(`${API}/users/@me`, { headers: { Authorization: `Bearer ${token}` } })).json(),
  userGuilds: async (token) => (await fetch(`${API}/users/@me/guilds`, { headers: { Authorization: `Bearer ${token}` } })).json(),
  botInGuild: (gid) => rest.get(Routes.guild(gid)).then(() => true, () => false),
  guildChannels: (gid) => rest.get(Routes.guildChannels(gid)),
  guildRoles: (gid) => rest.get(Routes.guildRoles(gid)),
  deleteWebhook: (id) => rest.delete(Routes.webhook(id)),
};

(async () => {
  await db.connect();
  const baseUrl = process.env.DASHBOARD_URL.replace(/\/+$/, '');
  const app = createApp({ db, premium, discord, config: { baseUrl, clientId: process.env.CLIENT_ID, inviteUrl: cfg.inviteUrl(process.env.CLIENT_ID) } });
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => console.log(`✅ Dashboard listening on :${port} (${baseUrl})`));
})().catch((e) => { console.error('Dashboard failed to start:', e); process.exit(1); });
