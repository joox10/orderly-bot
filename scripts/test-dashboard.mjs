// Dashboard tests: the real handler + data layer + sessions against a tiny in-memory MongoDB,
// with Discord faked. Run: node scripts/test-dashboard.mjs
import assert from 'node:assert/strict';
import { Binary } from 'mongodb';
import { createHandler, newCache } from '../dashboard/core.mjs';
import { makeData, makeSessions } from '../dashboard/data.mjs';

// ---------- minimal in-memory Db (just the calls the dashboard makes) ----------
function fakeDb() {
  const tables = new Map();
  const table = (n) => { if (!tables.has(n)) tables.set(n, new Map()); return tables.get(n); };
  const match = (doc, f) => Object.entries(f).every(([k, v]) => (v && typeof v === 'object' && '$in' in v ? v.$in.includes(doc[k]) : doc[k] === v));
  const apply = (doc, upd, inserting) => {
    Object.assign(doc, upd.$set || {});
    if (inserting) for (const [k, v] of Object.entries(upd.$setOnInsert || {})) if (!(k in (upd.$set || {}))) doc[k] = v;
    return doc;
  };
  return {
    tables,
    collection(name) {
      const t = table(name);
      const rows = (f) => [...t.values()].filter((d) => match(d, f));
      const cursor = (list) => ({
        sort(spec) { const [[k, dir]] = Object.entries(spec); list = [...list].sort((a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * dir); return this; },
        limit(n) { list = list.slice(0, n); return this; },
        toArray: async () => list.map((d) => ({ ...d })),
      });
      return {
        find: (f = {}, opts = {}) => {
          const pr = opts.projection;
          const c = cursor(rows(f));
          if (!pr) return c;
          const toArray = c.toArray;
          c.toArray = async () => (await toArray()).map((d) => Object.fromEntries(Object.entries(d).filter(([k]) => k === '_id' || pr[k])));
          return c;
        },
        findOne: async (f) => { const d = rows(f)[0]; return d ? { ...d } : null; },
        async updateOne(f, upd, { upsert } = {}) {
          const d = rows(f)[0];
          if (d) { apply(d, upd, false); return { upsertedCount: 0 }; }
          if (!upsert) return { upsertedCount: 0 };
          const nd = apply({ ...Object.fromEntries(Object.entries(f).filter(([, v]) => typeof v !== 'object')) }, upd, true);
          t.set(nd._id, nd); return { upsertedCount: 1 };
        },
        async findOneAndUpdate(f, upd, { upsert } = {}) {
          await this.updateOne(f, upd, { upsert });
          return { ...rows(f)[0] };
        },
        async deleteOne(f) { const d = rows(f)[0]; if (d) t.delete(d._id); return { deletedCount: d ? 1 : 0 }; },
        async deleteMany(f) { const l = rows(f); l.forEach((d) => t.delete(d._id)); return { deletedCount: l.length }; },
        async insertOne(d) { assert(!t.has(d._id), 'duplicate _id'); t.set(d._id, { ...d }); },
        async createIndex() {},
      };
    },
  };
}

// ---------- fixtures ----------
const GID = '111111111111111111', OTHER = '222222222222222222', NOPERM = '333333333333333333';
const CH = (n) => `50000000000000000${n}`;
const CAT = '600000000000000001', ROLE_A = '700000000000000001', ROLE_B = '700000000000000002';

const mongo = fakeDb();
const data = makeData(mongo);
const sessions = makeSessions(mongo, { ttlMs: 7 * 24 * 3600 * 1000 });
const calls = { webhookDeleted: [] };
const discord = {
  exchangeCode: async (c) => (c === 'good' ? 'tok' : null),
  userMe: async () => ({ id: '9', username: 'joox', global_name: 'Joox', avatar: null }),
  userGuilds: async () => [
    { id: GID, name: 'Shop', owner: false, permissions: '32' },
    { id: NOPERM, name: 'Nope', owner: false, permissions: '0' },
    { id: OTHER, name: 'NoBot', owner: true, permissions: '8' },
  ],
  botInGuild: async (g) => g === GID,
  guildChannels: async () => [1, 2, 3, 4].map((n) => ({ id: CH(n), type: 0, name: `room${n}`, parent_id: null })).concat([{ id: CAT, type: 4, name: 'Tickets' }]),
  guildRoles: async () => [{ id: GID, name: '@everyone', position: 0 }, { id: ROLE_A, name: 'Sellers', position: 2 }, { id: ROLE_B, name: 'Support', position: 1 }],
  deleteWebhook: async (id) => { calls.webhookDeleted.push(id); },
};
const handle = createHandler({ data, sessions, discord, cache: newCache(), config: { baseUrl: 'https://dash.example', clientId: '1', inviteUrl: 'https://invite' } });

let cookie = '';
async function call(method, path, body, headers = {}) {
  const req = new Request(`https://dash.example${path}`, {
    method,
    headers: { 'content-type': 'application/json', cookie, ...(method !== 'GET' ? { 'x-requested-with': 'orderly-dashboard' } : {}), ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const res = await handle(req);
  const text = await res.text();
  let j; try { j = JSON.parse(text); } catch { j = text; }
  return { s: res.status, j, h: res.headers, text };
}

// ---------- login ----------
assert.equal((await call('GET', '/api/me')).s, 401, 'no session -> 401');
const lg = await call('GET', '/auth/login');
assert.equal(lg.s, 302);
assert.match(lg.h.get('location'), /^https:\/\/discord\.com\/oauth2\/authorize\?.*redirect_uri=https%3A%2F%2Fdash\.example%2Fauth%2Fcallback/);
const state = /oauth_state=([a-f0-9]+)/.exec(lg.h.get('set-cookie'))[1];
assert.match(lg.h.get('set-cookie'), /HttpOnly; SameSite=Lax.*Secure/);
assert.equal((await call('GET', '/auth/callback?code=good&state=bad', undefined, { cookie: `oauth_state=${state}` })).s, 400, 'wrong state');
assert.equal((await call('GET', `/auth/callback?code=bad&state=${state}`, undefined, { cookie: `oauth_state=${state}` })).s, 400, 'discord refuses');
const cb = await call('GET', `/auth/callback?code=good&state=${state}`, undefined, { cookie: `oauth_state=${state}` });
assert.equal(cb.s, 302);
assert.equal(cb.h.get('location'), '/dashboard/');
const sid = /sid=([a-f0-9]{64})/.exec(cb.h.get('set-cookie'))[1];
cookie = `sid=${sid}`;
const stored = [...mongo.tables.get('dash_sessions').values()];
assert.equal(stored.length, 1);
assert.notEqual(stored[0]._id, sid, 'the raw session id is never stored');
assert.match(stored[0]._id, /^[a-f0-9]{64}$/);
assert(stored[0].exp instanceof Date, 'exp is a Date so the TTL index can expire it');

const me = await call('GET', '/api/me');
assert.equal(me.s, 200);
assert.deepEqual(me.j.guilds.map((g) => [g.name, g.bot_in]), [['Shop', true], ['NoBot', false]], 'only manageable servers, bot servers first');
assert.equal(me.j.user.name, 'Joox');
assert.equal(me.h.get('cache-control'), 'no-store');

// ---------- access rules ----------
assert.equal((await call('GET', `/api/guilds/${NOPERM}/rooms`)).s, 403, 'no Manage Server');
assert.equal((await call('GET', `/api/guilds/${OTHER}/rooms`)).s, 404, 'bot not in server');
assert.equal((await call('GET', '/api/guilds/999999999999999999/rooms')).s, 403, 'not a member');
assert.equal((await call('POST', `/api/guilds/${GID}/rooms`, {}, { 'x-requested-with': 'x' })).s, 403, 'csrf');
assert.equal((await call('POST', `/api/guilds/${GID}/rooms`, '{not json')).j.error, 'bad_json');
assert.equal((await call('POST', `/api/guilds/${GID}/rooms`, JSON.stringify({ x: 'a'.repeat(60_000) }))).s, 413, 'body too large');
assert.equal((await call('GET', '/api/nope')).s, 404);

// ---------- rooms + plan limit ----------
const mk = (n, extra = {}) => call('POST', `/api/guilds/${GID}/rooms`, { channel_id: CH(n), category_id: CAT, mention_type: 'none', mention_role_ids: [], ...extra });
assert.equal((await mk(1)).s, 200);
const first = mongo.tables.get('rooms').get(CH(1));
assert.equal(first.enabled, false, 'new rooms start as drafts');
assert.equal(first.webhook_id, null);
assert.equal(first.guild_id, GID);
assert.equal((await mk(2)).s, 200);
assert.equal((await mk(3)).s, 200);
assert.equal((await mk(4)).j.error, 'room_limit', 'free plan: 3 rooms');
assert.equal((await mk(1, { mention_type: 'role' })).j.error, 'role_needed');
assert.equal((await mk(1, { mention_role_ids: [ROLE_A] })).j.error, 'role_extra');
assert.equal((await mk(1, { mention_type: 'role', mention_role_ids: ['999999999999999999'] })).j.error, 'bad_roles');
assert.equal((await mk(1, { mention_type: 'role', mention_role_ids: [ROLE_A, ROLE_B, ROLE_A, '700000000000000003'] })).j.error, 'bad_roles');
assert.equal((await mk(1, { category_id: CH(2) })).j.error, 'bad_category');
assert.equal((await mk(9)).j.error, 'bad_channel');
assert.equal((await mk(1, { mention_type: 'nobody' })).j.error, 'bad_mention');
assert.equal((await mk(1, { mention_type: 'role', mention_role_ids: [ROLE_A] })).j.mention_type, 'role', 'editing an existing room is allowed at the limit');
assert.equal((await call('PATCH', `/api/guilds/${GID}/rooms/${CH(1)}`, { enabled: true })).j.enabled, true);
assert.equal((await call('PATCH', `/api/guilds/${GID}/rooms/${CH(1)}`, { mention_type: 'here' })).j.error, 'role_extra', 'must clear roles when leaving "role"');
assert.equal((await call('PATCH', `/api/guilds/${GID}/rooms/${CH(1)}`, { mention_type: 'here', mention_role_ids: [] })).j.mention_type, 'here');
assert.equal((await call('PATCH', `/api/guilds/${GID}/rooms/${CH(7)}`, { enabled: true })).s, 404);

// a room that belongs to another server can never be touched or taken over
mongo.tables.get('rooms').set(CH(4), { _id: CH(4), channel_id: CH(4), guild_id: OTHER, mention_type: 'none', mention_role_ids: [], category_id: CAT, enabled: true, created_at: 1 });
assert.equal((await call('PATCH', `/api/guilds/${GID}/rooms/${CH(4)}`, { enabled: false })).s, 404);
assert.equal((await call('DELETE', `/api/guilds/${GID}/rooms/${CH(4)}`)).s, 404);
assert.equal((await mk(4)).s, 409);
assert.equal(mongo.tables.get('rooms').get(CH(4)).enabled, true);

// delete: webhook removed, line image row removed
mongo.tables.get('rooms').get(CH(3)).webhook_id = 'wh1';
mongo.tables.get('line_images') ?? mongo.collection('line_images');
mongo.tables.get('line_images').set(`room:${CH(3)}`, { _id: `room:${CH(3)}` });
assert.equal((await call('DELETE', `/api/guilds/${GID}/rooms/${CH(3)}`)).s, 200);
assert.deepEqual(calls.webhookDeleted, ['wh1']);
assert.equal(mongo.tables.get('line_images').size, 0);
const list = await call('GET', `/api/guilds/${GID}/rooms`);
assert.deepEqual(list.j.map((r) => r.channel_id), [CH(1), CH(2)]);
assert('webhook_token' in list.j[0] === false, 'webhook secrets are never sent to the browser');

// legacy room (single mention_role_id, no enabled flag) is read correctly
mongo.tables.get('rooms').set(CH(2), { _id: CH(2), channel_id: CH(2), guild_id: GID, mention_type: 'role', mention_role_id: ROLE_B, category_id: CAT, created_at: 5 });
const legacy = (await call('GET', `/api/guilds/${GID}/rooms`)).j.find((r) => r.channel_id === CH(2));
assert.deepEqual([legacy.mention_role_ids, legacy.enabled], [[ROLE_B], true]);

// ---------- premium raises the room limit ----------
mongo.tables.set('premium', new Map([[GID, { _id: GID, guild_id: GID, expires_at: null }]]));
assert.equal((await mk(3)).s, 200);
assert.equal((await mk(4, {})).s, 409, 'still not stealing');
assert.equal((await call('GET', `/api/guilds/${GID}/overview`)).j.plan.tier, 'premium');
mongo.tables.get('premium').get(GID).expires_at = Date.now() - 1000;
assert.equal((await call('GET', `/api/guilds/${GID}/overview`)).j.plan.tier, 'free', 'expired premium falls back to free');
assert.equal((await call('GET', `/api/guilds/${GID}/overview`)).j.plan.rooms, 3);

// ---------- settings ----------
const put = (b) => call('PUT', `/api/guilds/${GID}/settings`, b);
assert.equal((await put({ ticket_limit: 99 })).j.error, 'bad_ticket_limit');
assert.equal((await put({ ticket_limit: 2.5 })).j.error, 'bad_ticket_limit');
assert.equal((await put({ evil: 1 })).j.error, 'unknown_evil');
assert.equal((await put({ _id: 'x' })).j.error, 'unknown__id');
assert.equal((await put({ messages: {} })).j.error, 'unknown_messages');
assert.equal((await put({ support_role_id: '999999999999999999' })).j.error, 'bad_support_role_id');
assert.equal((await put({ logs_channel_id: CAT })).j.error, 'bad_logs_channel_id', 'a category is not a text channel');
assert.equal((await put({ form_questions: ['a', ''] })).j.error, 'bad_form_questions');
assert.equal((await put({ form_questions: Array(6).fill('q') })).j.error, 'bad_form_questions');
assert.equal((await put({ form_questions: ['a', 'b', 'c'] })).j.error, 'form_limit', 'free plan: 2 form questions');
mongo.tables.get('premium').get(GID).expires_at = null;
assert.equal((await put({ form_questions: ['a', 'b', 'c', 'd', 'e'] })).s, 200, 'premium: 5 form questions');
mongo.tables.get('premium').get(GID).expires_at = Date.now() - 1000;
assert.equal((await put({ warn_roles: [ROLE_A, '1'] })).j.error, 'bad_warn_roles');
assert.equal((await put({ seller_roles: [ROLE_A, '1'] })).j.error, 'bad_seller_roles');
assert.equal((await put({ seller_roles: [GID] })).j.error, 'bad_seller_roles', '@everyone cannot be a seller role');
assert.equal((await put({ seller_roles: [ROLE_A, ROLE_A] })).s, 200);
assert.deepEqual(mongo.tables.get('settings').get(GID).seller_roles, [ROLE_A]);
assert.equal((await put({ seller_roles: [] })).s, 200);
assert.equal((await put({})).s, 200);
assert.equal((await put({ support_role_id: ROLE_B, form_questions: ['Name?', ' Price? '], warn_action: 'none', logs_channel_id: CH(1), warn_roles: [ROLE_A, ROLE_A], ticket_limit: 4, banned_words: ['x'] })).s, 200);
const doc = mongo.tables.get('settings').get(GID);
assert.deepEqual(doc.form_questions, ['Name?', 'Price?']);
assert.equal(doc.ticket_limit, 4);
assert.deepEqual(doc.warn_roles, [ROLE_A]);
assert.equal(doc.language, 'en', 'defaults are filled in for a server that had no settings row');
assert.equal(doc.guild_id, GID);
const got = (await call('GET', `/api/guilds/${GID}/settings`)).j;
assert.equal(got.support_role_id, ROLE_B);
assert.equal(got.warn_action, 'none');
assert(!('messages' in got) && !('line_file' in got), 'only dashboard fields are exposed');
assert.equal((await put({ support_role_id: null, logs_channel_id: null })).s, 200);
assert.equal(mongo.tables.get('settings').get(GID).support_role_id, null);

// ---------- whitelist ----------
const wl = (m, b) => call(m, `/api/guilds/${GID}/whitelist`, b);
assert.deepEqual((await wl('POST', { kind: 'mention', target_type: 'role', target_id: ROLE_A })).j.mention.roles, [ROLE_A]);
assert.deepEqual((await wl('POST', { kind: 'bypass', target_type: 'user', target_id: '123456789012345678' })).j.bypass.users, ['123456789012345678']);
await wl('POST', { kind: 'bypass', target_type: 'user', target_id: '123456789012345678' });
assert.equal((await wl('GET')).j.bypass.users.length, 1, 'adding twice does not duplicate');
assert.equal((await wl('POST', { kind: 'x', target_type: 'role', target_id: ROLE_A })).j.error, 'bad_target');
assert.equal((await wl('POST', { kind: 'bypass', target_type: 'role', target_id: '999999999999999999' })).j.error, 'bad_target', 'role must exist in this server');
mongo.tables.set('bypass_roles', new Map([['k', { _id: 'k', guild_id: GID, role_id: ROLE_B }]]));
assert.deepEqual((await wl('GET')).j.bypass.roles, [ROLE_B], 'legacy /bypass roles are shown');
assert.deepEqual((await wl('DELETE', { kind: 'bypass', target_type: 'role', target_id: ROLE_B })).j.bypass.roles, [], 'and can be removed');
assert.deepEqual((await wl('DELETE', { kind: 'mention', target_type: 'role', target_id: ROLE_A })).j.mention.roles, []);

// ---------- tickets, stats, transcripts ----------
const tk = (id, extra) => ({ _id: id, id, guild_id: GID, code: `T${id}`, status: 'closed', created_at: id, rating: null, ...extra });
mongo.tables.set('tickets', new Map([
  [1, tk(1, { status: 'open' })],
  [2, tk(2, { rating: 5, closed_by: '42', close_reason: 'done' })],
  [3, tk(3, { rating: 3, closed_by: 'auto', close_reason: 'idle', notes: ['secret'] })],
  [4, { ...tk(4), guild_id: OTHER }],
]));
const ov = (await call('GET', `/api/guilds/${GID}/overview`)).j;
assert.deepEqual(ov.stats.totals, { total: 3, open: 1, closed: 2 });
assert.equal(ov.stats.rating.avg, 4);
assert.deepEqual(ov.stats.topStaff, [{ closed_by: '42', c: 1 }], 'auto-closes are not staff');
assert.equal(ov.language, 'en');
const tl = (await call('GET', `/api/guilds/${GID}/tickets`)).j;
assert.deepEqual(tl.map((t) => t.id), [3, 2, 1], 'newest first, only this server');
assert(!('notes' in tl[0]), 'ticket notes are not exposed in the list');

mongo.tables.set('transcripts', new Map([['TR-AAAA-BBBB', { _id: 'TR-AAAA-BBBB', guild_id: GID, ticket_id: 2, name: 'x', data: new Binary(Buffer.from('<b>hi</b>')), saved_at: 1 }],
  ['TR-CCCC-DDDD', { _id: 'TR-CCCC-DDDD', guild_id: OTHER, data: new Binary(Buffer.from('other')), saved_at: 1 }]]));
const trr = await call('GET', `/api/guilds/${GID}/transcripts/tr-aaaa-bbbb`);
assert.equal(trr.s, 200);
assert.equal(trr.text, '<b>hi</b>');
assert.match(trr.h.get('content-disposition'), /^attachment; filename="TR-AAAA-BBBB\.html"$/);
assert.equal(trr.h.get('content-security-policy'), 'sandbox');
assert.equal((await call('GET', `/api/guilds/${GID}/transcripts/TR-CCCC-DDDD`)).s, 404, "another server's transcript");
assert.equal((await call('GET', `/api/guilds/${GID}/transcripts/nope`)).j.error, 'bad_code');

// ---------- logout + expiry ----------
assert.equal((await call('POST', '/auth/logout', undefined, { 'x-requested-with': 'no' })).s, 403);
const lo = await call('POST', '/auth/logout');
assert.equal(lo.s, 200);
assert.match(lo.h.get('set-cookie'), /sid=; .*Max-Age=0/);
assert.equal(mongo.tables.get('dash_sessions').size, 0);
assert.equal((await call('GET', '/api/me')).s, 401, 'session is gone server-side');

const cb2 = await call('GET', `/auth/callback?code=good&state=${state}`, undefined, { cookie: `oauth_state=${state}` });
cookie = `sid=${/sid=([a-f0-9]{64})/.exec(cb2.h.get('set-cookie'))[1]}`;
assert.equal((await call('GET', '/api/me')).s, 200);
[...mongo.tables.get('dash_sessions').values()][0].exp = new Date(Date.now() - 1);
assert.equal((await call('GET', '/api/me')).s, 401, 'expired session is rejected even before the TTL monitor deletes it');

// ---------- rate limit ----------
const cb3 = await call('GET', `/auth/callback?code=good&state=${state}`, undefined, { cookie: `oauth_state=${state}` });
cookie = `sid=${/sid=([a-f0-9]{64})/.exec(cb3.h.get('set-cookie'))[1]}`;
let last;
for (let i = 0; i < 185; i++) last = await call('GET', `/api/guilds/${GID}/tickets`);
assert.equal(last.s, 429);

console.log('dashboard tests: all passed');
