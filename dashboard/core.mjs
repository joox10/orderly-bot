// Orderly dashboard: Discord login + JSON API, written against the Web standard Request/Response
// so it runs unchanged in a Cloudflare Pages Function and in plain Node (tests).
// Everything external (database, Discord, sessions) is injected, so no network is needed to test it.
const ID = /^\d{15,22}$/;
const MANAGE = 0x20n;      // Manage Server
const ADMIN = 0x8n;        // Administrator
const SESSION_MS = 7 * 24 * 3600 * 1000;
const MAX_BODY = 50 * 1024;
const MENTIONS = ['everyone', 'here', 'role', 'none'];

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'",
  'Cache-Control': 'no-store',
};

const randomHex = (bytes) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Small per-isolate memory (Discord lookups, rate limiter). Holds plain data only. */
export const newCache = () => ({ bot: new Map(), meta: new Map(), rate: new Map() });

export function createHandler({ data, sessions, discord, config, cache = newCache() }) {
  const secure = config.baseUrl.startsWith('https://');

  // ---------- helpers ----------
  const parseCookies = (req) => Object.fromEntries((req.headers.get('cookie') || '').split(';').map((c) => c.trim().split(/=(.*)/s).slice(0, 2)).filter((p) => p[0]));
  const cookieHeader = (name, value, maxAgeMs) =>
    `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(maxAgeMs / 1000)}${secure ? '; Secure' : ''}`;

  const respond = (body, { status = 200, headers = {}, cookies = [] } = {}) => {
    const h = new Headers({ ...SECURITY_HEADERS, ...headers });
    for (const c of cookies) h.append('Set-Cookie', c);
    return new Response(body, { status, headers: h });
  };
  const json = (obj, status = 200, cookies = []) => respond(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' }, cookies });
  const bad = (msg, status = 400) => json({ error: msg }, status);
  const html = (text, status = 200) => respond(text, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  const redirect = (to, cookies = []) => respond(null, { status: 302, headers: { Location: to }, cookies });

  const readBody = async (req) => {
    const text = await req.text();
    if (text.length > MAX_BODY) throw Object.assign(new Error('too_large'), { status: 413 });
    if (!text) return {};
    try { const v = JSON.parse(text); return v && typeof v === 'object' ? v : {}; } catch { throw Object.assign(new Error('bad_json'), { status: 400 }); }
  };

  const canManage = (g) => g.owner || (BigInt(g.permissions) & (MANAGE | ADMIN)) !== 0n;

  const botIn = async (gid) => {
    const hit = cache.bot.get(gid);
    if (hit && hit.at > Date.now() - 60_000) return hit.v;
    const v = await discord.botInGuild(gid);
    cache.bot.set(gid, { v, at: Date.now() });
    return v;
  };

  const metaOf = async (gid) => {
    const hit = cache.meta.get(gid);
    if (hit && hit.at > Date.now() - 30_000) return hit.v;
    const [channels, roles] = await Promise.all([discord.guildChannels(gid), discord.guildRoles(gid)]);
    const v = {
      channels: channels.filter((c) => c.type === 0 || c.type === 5).map((c) => ({ id: c.id, name: c.name, parent_id: c.parent_id ?? null })),
      categories: channels.filter((c) => c.type === 4).map((c) => ({ id: c.id, name: c.name })),
      roles: roles.filter((r) => r.id !== gid).sort((a, b) => b.position - a.position).map((r) => ({ id: r.id, name: r.name, managed: !!r.managed, mentionable: !!r.mentionable })),
    };
    cache.meta.set(gid, { v, at: Date.now() });
    return v;
  };

  // ---------- validation (mirrors the bot's own rules) ----------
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

  const roomView = (r) => ({
    channel_id: r.channel_id, category_id: r.category_id, mention_type: r.mention_type,
    mention_role_ids: r.mention_role_ids, enabled: r.enabled, created_at: r.created_at ?? null,
  });
  const wlOut = (wl) => ({
    bypass: { roles: [...wl.bypass.roles], users: [...wl.bypass.users] },
    mention: { roles: [...wl.mention.roles], users: [...wl.mention.users] },
  });

  /** Returns an error string, or null when the combination is valid. */
  const checkRoom = (meta, { type, roleIds, cat }) => {
    if (!MENTIONS.includes(type)) return 'bad_mention';
    if (!meta.categories.some((c) => c.id === cat)) return 'bad_category';
    if (roleIds.length > 3 || roleIds.some((id) => !meta.roles.some((r) => r.id === id))) return 'bad_roles';
    if (type === 'role' && !roleIds.length) return 'role_needed';
    if (type !== 'role' && roleIds.length) return 'role_extra';
    return null;
  };

  // ---------- routes ----------
  const login = () => {
    const state = randomHex(16);
    const q = new URLSearchParams({
      client_id: config.clientId, response_type: 'code', scope: 'identify guilds',
      redirect_uri: `${config.baseUrl}/auth/callback`, state, prompt: 'none',
    });
    return redirect(`https://discord.com/oauth2/authorize?${q}`, [cookieHeader('oauth_state', state, 10 * 60 * 1000)]);
  };

  const callback = async (req, url) => {
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    const clear = [cookieHeader('oauth_state', '', 0)];
    if (!code || !state || parseCookies(req).oauth_state !== state) return respond('Login expired. Go back and try again.', { status: 400, cookies: clear });
    const token = await discord.exchangeCode(code, `${config.baseUrl}/auth/callback`);
    if (!token) return respond('Discord refused the login.', { status: 400, cookies: clear });
    const [user, guilds] = await Promise.all([discord.userMe(token), discord.userGuilds(token)]);
    const sid = randomHex(32);
    await sessions.create(sid, {
      user: { id: user.id, name: user.global_name || user.username, avatar: user.avatar },
      guilds: guilds.map((g) => ({ id: g.id, name: g.name, icon: g.icon, owner: !!g.owner, permissions: String(g.permissions) })),
    });
    return redirect('/dashboard/', [...clear, cookieHeader('sid', sid, SESSION_MS)]);
  };

  const guildRoute = async (req, session, gid, rest) => {
    const g = session.guilds.find((x) => x.id === gid);
    if (!g || !canManage(g)) return bad('forbidden', 403);
    if (!(await botIn(g.id))) return bad('bot_not_in_guild', 404);
    const method = req.method;
    const [what, arg] = rest;
    const body = method === 'GET' || method === 'HEAD' ? {} : await readBody(req);

    if (what === 'overview' && method === 'GET' && !arg) {
      const [plan, rooms, stats, settings] = await Promise.all([data.getPlan(gid), data.listRooms(gid), data.stats(gid), data.getSettings(gid)]);
      return json({
        plan: { tier: plan.tier, expires_at: plan.expires_at, rooms: plan.rooms, ticketCap: plan.ticketCap, formQuestions: plan.formQuestions, transcriptDays: plan.transcriptDays },
        rooms: { used: rooms.length, enabled: rooms.filter((r) => r.enabled).length },
        stats, language: settings.language,
      });
    }

    if (what === 'meta' && method === 'GET' && !arg) return json(await metaOf(gid));

    if (what === 'rooms') {
      if (!arg && method === 'GET') return json((await data.listRooms(gid)).map(roomView));

      if (!arg && method === 'POST') {
        const meta = await metaOf(gid);
        if (!meta.channels.some((c) => c.id === body.channel_id)) return bad('bad_channel');
        const roleIds = [...new Set(Array.isArray(body.mention_role_ids) ? body.mention_role_ids : [])];
        const err = checkRoom(meta, { type: body.mention_type, roleIds, cat: body.category_id });
        if (err) return bad(err);
        const existing = await data.getRoom(body.channel_id);
        if (existing && existing.guild_id !== gid) return bad('other_guild', 409);
        if (!existing) {
          const plan = await data.getPlan(gid);
          if ((await data.listRooms(gid)).length >= plan.rooms) return bad('room_limit', 403);
        }
        await data.upsertRoom({ channel_id: body.channel_id, guild_id: gid, mention_type: body.mention_type, mention_role_ids: roleIds, category_id: body.category_id });
        return json(roomView(await data.getRoom(body.channel_id)));
      }

      if (arg) {
        const room = await data.getRoom(arg);
        if (!room || room.guild_id !== gid) return bad('not_found', 404);

        if (method === 'PATCH') {
          if (typeof body.enabled === 'boolean') await data.setRoomEnabled(room.channel_id, body.enabled);
          if (body.mention_type !== undefined || body.mention_role_ids !== undefined || body.category_id !== undefined) {
            const meta = await metaOf(gid);
            const next = {
              type: body.mention_type ?? room.mention_type,
              roleIds: [...new Set(body.mention_role_ids ?? room.mention_role_ids)],
              cat: body.category_id ?? room.category_id,
            };
            const err = checkRoom(meta, next);
            if (err) return bad(err);
            await data.upsertRoom({ channel_id: room.channel_id, guild_id: gid, mention_type: next.type, mention_role_ids: next.roleIds, category_id: next.cat });
          }
          return json(roomView(await data.getRoom(room.channel_id)));
        }

        if (method === 'DELETE') {
          if (room.webhook_id) await discord.deleteWebhook(room.webhook_id).catch(() => {});
          await data.deleteRoom(room.channel_id);
          return json({ ok: true });
        }
      }
    }

    if (what === 'settings' && !arg) {
      if (method === 'GET') {
        const s = await data.getSettings(gid);
        const out = {};
        for (const k of [...Object.keys(FIELDS), ...ROLE_FIELDS, ...CHANNEL_FIELDS, 'warn_roles', 'seller_roles']) out[k] = s[k] ?? null;
        return json(out);
      }
      if (method === 'PUT') {
        const meta = await metaOf(gid);
        const changes = {};
        for (const [k, v] of Object.entries(body)) {
          if (FIELDS[k]) { if (!FIELDS[k](v)) return bad(`bad_${k}`); changes[k] = Array.isArray(v) ? v.map((s) => s.trim()) : v; }
          else if (ROLE_FIELDS.includes(k)) { if (v !== null && !(isId(v) && meta.roles.some((r) => r.id === v))) return bad(`bad_${k}`); changes[k] = v; }
          else if (CHANNEL_FIELDS.includes(k)) { if (v !== null && !(isId(v) && meta.channels.some((c) => c.id === v))) return bad(`bad_${k}`); changes[k] = v; }
          else if (k === 'warn_roles') {
            if (!Array.isArray(v) || v.length > 25 || v.some((id) => !meta.roles.some((r) => r.id === id))) return bad('bad_warn_roles');
            changes[k] = [...new Set(v)];
          } else if (k === 'seller_roles') {
            if (!Array.isArray(v) || v.length > 10 || v.some((id) => id === gid || !meta.roles.some((r) => r.id === id))) return bad('bad_seller_roles');
            changes[k] = [...new Set(v)];
          } else return bad(`unknown_${k}`);
        }
        if (changes.form_questions && changes.form_questions.length > (await data.getPlan(gid)).formQuestions) return bad('form_limit', 403);
        if (Object.keys(changes).length) await data.setSettings(gid, changes);
        return json({ ok: true, changed: Object.keys(changes) });
      }
    }

    if (what === 'whitelist' && !arg) {
      if (method === 'GET') return json(wlOut(await data.getWhitelist(gid)));
      if (method === 'POST' || method === 'DELETE') {
        const { kind, target_type: type, target_id: id } = body;
        if (!['bypass', 'mention'].includes(kind) || !['role', 'user'].includes(type) || !isId(id)) return bad('bad_target');
        if (type === 'role' && !(await metaOf(gid)).roles.some((r) => r.id === id)) return bad('bad_target');
        if (method === 'POST') await data.addWhitelist(gid, kind, type, id);
        else await data.removeWhitelist(gid, kind, type, id);
        return json(wlOut(await data.getWhitelist(gid)));
      }
    }

    if (what === 'tickets' && method === 'GET' && !arg) return json(await data.recentTickets(gid, 30));

    if (what === 'transcripts' && method === 'GET' && arg) {
      const code = String(arg).toUpperCase();
      if (!/^TR-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) return bad('bad_code');
      const tr = await data.getTranscript(code);
      if (!tr || tr.guild_id !== gid) return bad('not_found', 404);
      // transcripts hold member-written text: never render them inside the dashboard origin
      return respond(tr.bytes, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Disposition': `attachment; filename="${code}.html"`, 'Content-Security-Policy': 'sandbox' } });
    }

    return bad('not_found', 404);
  };

  const api = async (req, url, parts) => {
    const sid = parseCookies(req).sid;
    const session = await sessions.get(sid);
    if (!session) return bad('unauthorized', 401);
    if (req.method !== 'GET' && req.headers.get('x-requested-with') !== 'orderly-dashboard') return bad('csrf', 403);

    const minute = Math.floor(Date.now() / 60000);
    const r = cache.rate.get(sid);
    if (!r || r.minute !== minute) { if (cache.rate.size > 5000) cache.rate.clear(); cache.rate.set(sid, { minute, n: 1 }); }
    else if (++r.n > 180) return bad('rate_limited', 429);

    if (parts[1] === 'me' && parts.length === 2 && req.method === 'GET') {
      const manageable = session.guilds.filter(canManage);
      const withBot = await Promise.all(manageable.map(async (g) => ({ id: g.id, name: g.name, icon: g.icon, bot_in: await botIn(g.id) })));
      return json({
        user: session.user, inviteUrl: config.inviteUrl,
        guilds: withBot.sort((a, b) => Number(b.bot_in) - Number(a.bot_in) || a.name.localeCompare(b.name)),
      });
    }
    if (parts[1] === 'guilds' && ID.test(parts[2] || '') && parts.length >= 4) return guildRoute(req, session, parts[2], parts.slice(3));
    return bad('not_found', 404);
  };

  return async function handle(req) {
    try {
      const url = new URL(req.url);
      const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
      if (parts[0] === 'auth') {
        if (parts[1] === 'login' && req.method === 'GET') return login();
        if (parts[1] === 'callback' && req.method === 'GET') return await callback(req, url);
        if (parts[1] === 'logout' && req.method === 'POST') {
          if (req.headers.get('x-requested-with') !== 'orderly-dashboard') return bad('csrf', 403);
          await sessions.delete(parseCookies(req).sid);
          return json({ ok: true }, 200, [cookieHeader('sid', '', 0)]);
        }
        return bad('not_found', 404);
      }
      if (parts[0] === 'api') return await api(req, url, parts);
      return bad('not_found', 404);
    } catch (e) {
      if (e.status) return bad(e.message, e.status);
      console.error('[dashboard]', e);
      return bad('server_error', 500);
    }
  };
}
