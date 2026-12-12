// Discord REST calls the dashboard needs: OAuth login (user token) and server lookups (bot token).
const API = 'https://discord.com/api/v10';

export function makeDiscord({ token, clientId, clientSecret, fetchImpl = fetch }) {
  const asUser = async (path, userToken) => {
    const r = await fetchImpl(`${API}${path}`, { headers: { Authorization: `Bearer ${userToken}` } });
    if (!r.ok) throw new Error(`discord ${path} -> ${r.status}`);
    return r.json();
  };
  const asBot = async (path, init = {}) => {
    const r = await fetchImpl(`${API}${path}`, { ...init, headers: { Authorization: `Bot ${token}` } });
    return r;
  };
  const botJson = async (path) => {
    const r = await asBot(path);
    if (!r.ok) throw new Error(`discord ${path} -> ${r.status}`);
    return r.json();
  };

  return {
    async exchangeCode(code, redirectUri) {
      const r = await fetchImpl(`${API}/oauth2/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, grant_type: 'authorization_code', code, redirect_uri: redirectUri }),
      });
      return r.ok ? (await r.json()).access_token : null;
    },
    userMe: (userToken) => asUser('/users/@me', userToken),
    async userGuilds(userToken) {
      const g = await asUser('/users/@me/guilds', userToken);
      if (!Array.isArray(g)) throw new Error('discord guilds: unexpected response');
      return g;
    },
    /** true when the bot is a member; 403/404 mean it is not. Anything else is an error, not "no". */
    async botInGuild(gid) {
      const r = await asBot(`/guilds/${gid}`);
      if (r.ok) return true;
      if (r.status === 403 || r.status === 404) return false;
      throw new Error(`discord guild ${gid} -> ${r.status}`);
    },
    guildChannels: (gid) => botJson(`/guilds/${gid}/channels`),
    guildRoles: (gid) => botJson(`/guilds/${gid}/roles`),
    async deleteWebhook(id) {
      const r = await asBot(`/webhooks/${id}`, { method: 'DELETE' });
      if (!r.ok && r.status !== 404) throw new Error(`discord webhook ${id} -> ${r.status}`);
    },
  };
}
