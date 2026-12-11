// Orderly dashboard: Discord login + JSON API + static pages.
// Runs as its own process (dashboard/server.js) and shares MongoDB with the bot, so the bot
// picks changes up through its normal cache expiry (<= 60 s). Everything Discord-related goes
// through the injected `discord` object so the app can be tested without a network.
const path = require('path');
const crypto = require('crypto');
const express = require('express');

const ID = /^\d{15,22}$/;
const MANAGE = 0x20n;      // Manage Server
const ADMIN = 0x8n;        // Administrator
const SESSION_MS = 7 * 24 * 3600 * 1000;

function createApp({ db, premium, discord, config }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '50kb' }));

  const sessions = new Map(); // sid -> { user, guilds, exp }
  const secure = config.baseUrl.startsWith('https://');

  // ---------- small helpers ----------
  const cookies = (req) => Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split(/=(.*)/s).slice(0, 2)).filter((p) => p[0]));
  const setCookie = (res, name, value, maxAgeMs) =>
    res.append('Set-Cookie', `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(maxAgeMs / 1000)}${secure ? '; Secure' : ''}`);
  const clearCookie = (res, name) => setCookie(res, name, '', 0);
  const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch((e) => { console.error('[dashboard]', e); bad(res, 'server_error', 500); });

  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' https://cdn.discordapp.com data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
    });
    next();
  });

  setInterval(() => { const now = Date.now(); for (const [k, v] of sessions) if (v.exp < now) sessions.delete(k); }, 10 * 60 * 1000).unref();

  // ---------- login ----------
  app.get('/auth/login', (req, res) => {
    const state = crypto.randomBytes(16).toString('hex');
    setCookie(res, 'oauth_state', state, 10 * 60 * 1000);
    const q = new URLSearchParams({
      client_id: config.clientId, response_type: 'code', scope: 'identify guilds',
      redirect_uri: `${config.baseUrl}/auth/callback`, state, prompt: 'none',
    });
    res.redirect(`https://discord.com/oauth2/authorize?${q}`);
  });

  app.get('/auth/callback', wrap(async (req, res) => {
    const { code, state } = req.query;
    if (!code || !state || cookies(req).oauth_state !== state) return res.status(400).send('Login expired. Go back and try again.');
    clearCookie(res, 'oauth_state');
    const token = await discord.exchangeCode(String(code), `${config.baseUrl}/auth/callback`);
    if (!token) return res.status(400).send('Discord refused the login.');
    const [user, guilds] = await Promise.all([discord.userMe(token), discord.userGuilds(token)]);
    const sid = crypto.randomBytes(32).toString('hex');
    sessions.set(sid, {
      user: { id: user.id, name: user.global_name || user.username, avatar: user.avatar },
      guilds: guilds.map((g) => ({ id: g.id, name: g.name, icon: g.icon, owner: !!g.owner, permissions: String(g.permissions) })),
      exp: Date.now() + SESSION_MS,
    });
    setCookie(res, 'sid', sid, SESSION_MS);
    res.redirect('/');
  }));

  app.post('/auth/logout', (req, res) => {
    sessions.delete(cookies(req).sid);
    clearCookie(res, 'sid');
    res.json({ ok: true });
  });

  // ---------- auth + CSRF for /api ----------
  const rate = new Map();
  app.use('/api', (req, res, next) => {
    const sid = cookies(req).sid;
    const s = sid && sessions.get(sid);
    if (!s || s.exp < Date.now()) return bad(res, 'unauthorized', 401);
    if (req.method !== 'GET' && req.headers['x-requested-with'] !== 'orderly-dashboard') return bad(res, 'csrf', 403);
    const minute = Math.floor(Date.now() / 60000);
    const r = rate.get(sid);
    if (!r || r.minute !== minute) rate.set(sid, { minute, n: 1 });
    else if (++r.n > 180) return bad(res, 'rate_limited', 429);
    req.session = s;
    next();
  });

  const canManage = (g) => g.owner || (BigInt(g.permissions) & (MANAGE | ADMIN)) !== 0n;

  const botIn = (() => {
    const cache = new Map();
    return async (gid) => {
      const hit = cache.get(gid);
      if (hit && hit.at > Date.now() - 60_000) return hit.v;
      const v = await discord.botInGuild(gid);
      cache.set(gid, { v, at: Date.now() });
      return v;
    };
  })();

  const metaOf = (() => {
    const cache = new Map();
    return async (gid) => {
      const hit = cache.get(gid);
      if (hit && hit.at > Date.now() - 30_000) return hit.v;
      const [channels, roles] = await Promise.all([discord.guildChannels(gid), discord.guildRoles(gid)]);
      const v = {
        channels: channels.filter((c) => c.type === 0 || c.type === 5).map((c) => ({ id: c.id, name: c.name, parent_id: c.parent_id ?? null })),
        categories: channels.filter((c) => c.type === 4).map((c) => ({ id: c.id, name: c.name })),
        roles: roles.filter((r) => r.id !== gid).sort((a, b) => b.position - a.position).map((r) => ({ id: r.id, name: r.name, managed: !!r.managed, mentionable: !!r.mentionable })),
      };
      cache.set(gid, { v, at: Date.now() });
      return v;
    };
  })();

  // everything under /api/guilds/:gid needs Manage Server (or admin/owner) AND the bot in that server
  app.use('/api/guilds/:gid', wrap(async (req, res, next) => {
    const g = req.session.guilds.find((x) => x.id === req.params.gid);
    if (!g || !canManage(g)) return bad(res, 'forbidden', 403);
    if (!(await botIn(g.id))) return bad(res, 'bot_not_in_guild', 404);
    req.gid = g.id;
    next();
  }));

  // ---------- who am I / which servers ----------
  app.get('/api/me', wrap(async (req, res) => {
    const { user, guilds } = req.session;
    const manageable = guilds.filter(canManage);
    const withBot = await Promise.all(manageable.map(async (g) => ({ id: g.id, name: g.name, icon: g.icon, bot_in: await botIn(g.id) })));
    res.json({
      user, inviteUrl: config.inviteUrl,
      guilds: withBot.sort((a, b) => Number(b.bot_in) - Number(a.bot_in) || a.name.localeCompare(b.name)),
    });
  }));

  // ---------- overview + meta ----------
  app.get('/api/guilds/:gid/overview', wrap(async (req, res) => {
    const [plan, rooms, stats, settings] = await Promise.all([
      premium.getPlan(req.gid), db.listRooms(req.gid), db.stats(req.gid), db.getSettings(req.gid),
    ]);
    res.json({
      plan: { tier: plan.tier, expires_at: plan.expires_at, rooms: plan.rooms, ticketCap: plan.ticketCap, transcriptDays: plan.transcriptDays },
      rooms: { used: rooms.length, enabled: rooms.filter((r) => r.enabled).length },
      stats, language: settings.language,
    });
  }));

  app.get('/api/guilds/:gid/meta', wrap(async (req, res) => res.json(await metaOf(req.gid))));

  // ---------- rooms ----------
  const MENTIONS = ['everyone', 'here', 'role', 'none'];
  const roomView = (r) => ({
    channel_id: r.channel_id, category_id: r.category_id, mention_type: r.mention_type,
    mention_role_ids: r.mention_role_ids, enabled: r.enabled, created_at: r.created_at ?? null,
  });

  app.get('/api/guilds/:gid/rooms', wrap(async (req, res) => res.json((await db.listRooms(req.gid)).map(roomView))));

  app.post('/api/guilds/:gid/rooms', wrap(async (req, res) => {
    const b = req.body || {};
    const meta = await metaOf(req.gid);
    if (!meta.channels.some((c) => c.id === b.channel_id)) return bad(res, 'bad_channel');
    if (!meta.categories.some((c) => c.id === b.category_id)) return bad(res, 'bad_category');
    if (!MENTIONS.includes(b.mention_type)) return bad(res, 'bad_mention');
    const roleIds = [...new Set(Array.isArray(b.mention_role_ids) ? b.mention_role_ids : [])];
    if (roleIds.length > 3 || roleIds.some((id) => !meta.roles.some((r) => r.id === id))) return bad(res, 'bad_roles');
    if (b.mention_type === 'role' && !roleIds.length) return bad(res, 'role_needed');
    if (b.mention_type !== 'role' && roleIds.length) return bad(res, 'role_extra');

    const existing = await db.getRoom(b.channel_id);
    if (existing && existing.guild_id !== req.gid) return bad(res, 'other_guild', 409);
    if (!existing) {
      const plan = await premium.getPlan(req.gid);
      if ((await db.listRooms(req.gid)).length >= plan.rooms) return bad(res, 'room_limit', 403);
    }
    await db.upsertRoom({ channel_id: b.channel_id, guild_id: req.gid, mention_type: b.mention_type, mention_role_ids: roleIds, category_id: b.category_id });
    res.json(roomView(await db.getRoom(b.channel_id)));
  }));

  const ownRoom = async (req, res) => {
    const room = await db.getRoom(req.params.cid);
    if (!room || room.guild_id !== req.gid) { bad(res, 'not_found', 404); return null; }
    return room;
  };

  app.patch('/api/guilds/:gid/rooms/:cid', wrap(async (req, res) => {
    const room = await ownRoom(req, res); if (!room) return;
    const b = req.body || {};
    if (typeof b.enabled === 'boolean') await db.setRoomEnabled(room.channel_id, b.enabled);
    if (b.mention_type !== undefined || b.mention_role_ids !== undefined || b.category_id !== undefined) {
      const meta = await metaOf(req.gid);
      const type = b.mention_type ?? room.mention_type;
      const roleIds = [...new Set(b.mention_role_ids ?? room.mention_role_ids)];
      const cat = b.category_id ?? room.category_id;
      if (!MENTIONS.includes(type)) return bad(res, 'bad_mention');
      if (!meta.categories.some((c) => c.id === cat)) return bad(res, 'bad_category');
      if (roleIds.length > 3 || roleIds.some((id) => !meta.roles.some((r) => r.id === id))) return bad(res, 'bad_roles');
      if (type === 'role' && !roleIds.length) return bad(res, 'role_needed');
      if (type !== 'role' && roleIds.length) return bad(res, 'role_extra');
      await db.upsertRoom({ channel_id: room.channel_id, guild_id: req.gid, mention_type: type, mention_role_ids: roleIds, category_id: cat });
    }
    res.json(roomView(await db.getRoom(room.channel_id)));
  }));

  app.delete('/api/guilds/:gid/rooms/:cid', wrap(async (req, res) => {
    const room = await ownRoom(req, res); if (!room) return;
    if (room.webhook_id) await discord.deleteWebhook(room.webhook_id).catch(() => {});
    await db.deleteRoom(room.channel_id);
    res.json({ ok: true });
  }));

  // ---------- ticket / warning / general settings ----------
  const isId = (v) => typeof v === 'string' && ID.test(v);
  const int = (min, max) => (v) => Number.isInteger(v) && v >= min && v <= max;
  const strList = (maxItems, maxLen) => (v) => Array.isArray(v) && v.length <= maxItems && v.every((s) => typeof s === 'string' && s.trim() && s.length <= maxLen);

  const FIELDS = {
    ticket_limit: int(1, 10),
    auto_close_hours: int(0, 720),
    post_cooldown: int(0, 3600),
    banned_words: strList(100, 50),
    form_questions: strList(5, 45),
    warn_max: int(1, 20),
    warn_days: int(1, 365),
    warn_action: (v) => ['timeout', 'remove_role', 'none'].includes(v),
    warn_timeout_minutes: int(1, 40320),
    language: (v) => v === 'en' || v === 'ar',
  };
  const ROLE_FIELDS = ['support_role_id', 'warn_remove_role_id'];
  const CHANNEL_FIELDS = ['ratings_channel_id', 'logs_channel_id'];

  app.get('/api/guilds/:gid/settings', wrap(async (req, res) => {
    const s = await db.getSettings(req.gid);
    const out = {};
    for (const k of [...Object.keys(FIELDS), ...ROLE_FIELDS, ...CHANNEL_FIELDS, 'warn_roles']) out[k] = s[k] ?? null;
    res.json(out);
  }));

  app.put('/api/guilds/:gid/settings', wrap(async (req, res) => {
    const b = req.body || {};
    const meta = await metaOf(req.gid);
    const changes = {};
    for (const [k, v] of Object.entries(b)) {
      if (FIELDS[k]) { if (!FIELDS[k](v)) return bad(res, `bad_${k}`); changes[k] = Array.isArray(v) ? v.map((s) => s.trim()) : v; }
      else if (ROLE_FIELDS.includes(k)) { if (v !== null && !(isId(v) && meta.roles.some((r) => r.id === v))) return bad(res, `bad_${k}`); changes[k] = v; }
      else if (CHANNEL_FIELDS.includes(k)) { if (v !== null && !(isId(v) && meta.channels.some((c) => c.id === v))) return bad(res, `bad_${k}`); changes[k] = v; }
      else if (k === 'warn_roles') {
        if (!Array.isArray(b[k]) || b[k].length > 25 || b[k].some((id) => !meta.roles.some((r) => r.id === id))) return bad(res, 'bad_warn_roles');
        changes[k] = [...new Set(b[k])];
      } else return bad(res, `unknown_${k}`);
    }
    for (const [k, v] of Object.entries(changes)) await db.setSetting(req.gid, k, v);
    res.json({ ok: true, changed: Object.keys(changes) });
  }));

  // ---------- whitelist ----------
  const wlOut = (wl) => ({
    bypass: { roles: [...wl.bypass.roles], users: [...wl.bypass.users] },
    mention: { roles: [...wl.mention.roles], users: [...wl.mention.users] },
  });
  const wlArgs = async (req, res) => {
    const { kind, target_type: type, target_id: id } = req.body || {};
    if (!['bypass', 'mention'].includes(kind) || !['role', 'user'].includes(type) || !isId(id)) { bad(res, 'bad_target'); return null; }
    if (type === 'role' && !(await metaOf(req.gid)).roles.some((r) => r.id === id)) { bad(res, 'bad_target'); return null; }
    return [kind, type, id];
  };
  app.get('/api/guilds/:gid/whitelist', wrap(async (req, res) => res.json(wlOut(await db.getWhitelist(req.gid)))));
  app.post('/api/guilds/:gid/whitelist', wrap(async (req, res) => {
    const a = await wlArgs(req, res); if (!a) return;
    await db.addWhitelist(req.gid, ...a);
    res.json(wlOut(await db.getWhitelist(req.gid)));
  }));
  app.delete('/api/guilds/:gid/whitelist', wrap(async (req, res) => {
    const a = await wlArgs(req, res); if (!a) return;
    await db.removeWhitelist(req.gid, ...a);
    res.json(wlOut(await db.getWhitelist(req.gid)));
  }));

  // ---------- tickets, transcripts ----------
  app.get('/api/guilds/:gid/tickets', wrap(async (req, res) => res.json(await db.recentTickets(req.gid, 30))));

  app.get('/api/guilds/:gid/transcripts/:code', wrap(async (req, res) => {
    const code = String(req.params.code).toUpperCase();
    if (!/^TR-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) return bad(res, 'bad_code');
    const tr = await db.getTranscript(code);
    if (!tr || tr.guild_id !== req.gid) return bad(res, 'not_found', 404);
    // transcripts hold member-written text: never render them inside the dashboard origin
    res.set({ 'Content-Type': 'text/html; charset=utf-8', 'Content-Disposition': `attachment; filename="${code}.html"`, 'Content-Security-Policy': 'sandbox' });
    res.send(tr.buffer);
  }));

  app.use('/api', (req, res) => bad(res, 'not_found', 404));
  app.use(express.static(path.join(__dirname, 'public'), { maxAge: '5m', index: 'index.html' }));
  return app;
}

module.exports = { createApp };
