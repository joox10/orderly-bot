// MongoDB Atlas storage. Every function is async except touchTicket (fire-and-forget).
// Hot paths (room lookup on every message, settings, bypass roles) are cached in memory
// for a short time and invalidated on every write made by this process.
const { MongoClient } = require('mongodb');
const cfg = require('./config');

let client;
let dbh;
const col = (name) => dbh.collection(name);

// ---------- tiny TTL cache ----------
const TTL = { settings: 30_000, rooms: 60_000, bypass: 30_000, line: 10 * 60_000, whitelist: 30_000, premium: 30_000 };
const caches = { settings: new Map(), rooms: new Map(), bypass: new Map(), line: new Map(), whitelist: new Map(), premium: new Map() };
function cached(name, key) {
  const hit = caches[name].get(key);
  return hit && Date.now() - hit.at < TTL[name] ? hit : null;
}
const remember = (name, key, value) => { caches[name].set(key, { value, at: Date.now() }); return value; };
const forget = (name, key) => caches[name].delete(key);

// Open ticket channels (channel_id -> last time we wrote last_activity), so a message in a
// normal channel never costs a database round-trip.
const openChannels = new Map();

// ---------- connection ----------
async function connect() {
  if (!cfg.mongoUri) throw new Error('MONGODB_URI is missing in .env');
  client = new MongoClient(cfg.mongoUri, { serverSelectionTimeoutMS: 15_000 });
  await client.connect();
  dbh = client.db(cfg.mongoDb);

  await Promise.all([
    col('rooms').createIndex({ guild_id: 1 }),
    col('bypass_roles').createIndex({ guild_id: 1, role_id: 1 }, { unique: true }),
    col('whitelist').createIndex({ guild_id: 1 }),
    col('coupons').createIndex({ guild_id: 1, code: 1 }, { unique: true }),
    col('reps').createIndex({ guild_id: 1, seller_id: 1, at: -1 }),
    col('posts').createIndex({ guild_id: 1 }),
    col('tickets').createIndex({ channel_id: 1 }),
    col('tickets').createIndex({ guild_id: 1, status: 1 }),
    col('tickets').createIndex({ guild_id: 1, customer_id: 1, status: 1 }),
    col('tickets').createIndex({ code: 1 }),
    col('warnings').createIndex({ guild_id: 1, user_id: 1 }),
    col('warnings').createIndex({ status: 1, expires_at: 1 }),
    col('reports').createIndex({ guild_id: 1, post_id: 1, reporter_id: 1 }),
    col('logs').createIndex({ guild_id: 1, category: 1, at: -1 }),
    col('audit_log').createIndex({ guild_id: 1, at: -1 }),
    col('audit_log').createIndex({ exp: 1 }, { expireAfterSeconds: 0 }),
    col('transcripts').createIndex({ saved_at: 1 }),
  ]);

  const open = await col('tickets').find({ status: 'open' }, { projection: { channel_id: 1 } }).toArray();
  for (const t of open) openChannels.set(t.channel_id, 0);
  console.log(`🍃 MongoDB connected (${cfg.mongoDb}) — ${open.length} open ticket(s)`);
}

const close = () => client?.close();

// ---------- settings ----------
const SETTING_DEFAULTS = {
  support_role_id: null,
  logs_channel_id: null,
  ratings_channel_id: null,
  line_file: null,
  welcome_file: null,      // optional image shown in the ticket welcome message (/welcome-image)
  ticket_limit: 3,
  auto_close_hours: 0,
  post_cooldown: 0,        // seconds between posts per member in product rooms (0 = off)
  banned_words: [],
  form_questions: [],      // questions shown in a form before an order ticket opens
  sla_hours: 0,                  // Premium: remind support when a ticket is still unclaimed after this many hours (0 = off)
  canned_replies: [],            // Premium: [{ name, text }] saved answers for /reply send
  leaderboard_channel_id: null,  // Premium: channel with the auto-updated seller leaderboard
  verified_sellers: [],          // Premium: user ids shown with a Verified badge on the seller card (max 50)
  rep_channel_id: null,    // where each new rep is announced (optional)
  leaderboard_message_id: null,
  card_theme: 'default',   // Premium: seller card look (see utils/card.js THEMES), 'brand' uses brand_color
  brand_color: null,       // Premium: accent colour (0xRRGGBB) of ticket panels, seller cards and stats
  payment_methods: [],     // Premium: options of the payment-method menu in the order form (max 10)
  messages: {},            // custom texts edited with /message
  // logs: one channel per category (falls back to logs_channel_id)
  log_channels: {},        // { posts, reports, warnings, settings, tickets, transcripts }
  // warnings / reports
  warn_max: 3,
  warn_days: 30,
  warn_action: 'timeout',  // timeout | remove_role | none
  warn_timeout_minutes: 1440,
  warn_remove_role_id: null,
  warn_roles: [],          // roles allowed to warn (Administrators always can)
  report_cooldown: 60,     // seconds between reports from the same member
  language: 'en',          // server language: en | ar (set with /language)
};

async function getSettings(guildId) {
  const hit = cached('settings', guildId);
  if (hit) return hit.value;
  const doc = await col('settings').findOneAndUpdate(
    { _id: guildId },
    { $setOnInsert: { guild_id: guildId, ...SETTING_DEFAULTS } },
    { upsert: true, returnDocument: 'after', includeResultMetadata: false },
  );
  return remember('settings', guildId, { ...SETTING_DEFAULTS, ...doc });
}

async function setSetting(guildId, field, value) {
  if (!(field in SETTING_DEFAULTS)) throw new Error(`Unknown setting: ${field}`);
  const { [field]: _skip, ...defaults } = SETTING_DEFAULTS;
  await col('settings').updateOne(
    { _id: guildId },
    { $set: { [field]: value }, $setOnInsert: { guild_id: guildId, ...defaults } },
    { upsert: true },
  );
  forget('settings', guildId);
}

// ---------- line image (stored in the database so it survives redeploys) ----------
function toBuffer(b) {
  if (Buffer.isBuffer(b)) return b;
  if (b?.buffer && typeof b.position === 'number') return Buffer.from(b.buffer.subarray(0, b.position));
  return Buffer.from(b.buffer ?? b);
}

async function setLineImage(guildId, name, buffer) {
  await col('line_images').updateOne({ _id: guildId }, { $set: { name, data: buffer } }, { upsert: true });
  await setSetting(guildId, 'line_file', name);
  forget('line', guildId);
}

async function removeLineImage(guildId) {
  await col('line_images').deleteOne({ _id: guildId });
  await setSetting(guildId, 'line_file', null);
  forget('line', guildId);
}

async function getLineImage(guildId) {
  const hit = cached('line', guildId);
  if (hit) return hit.value;
  const doc = await col('line_images').findOne({ _id: guildId });
  return remember('line', guildId, doc ? { name: doc.name, buffer: toBuffer(doc.data) } : null);
}

// ---------- ticket welcome image (optional) ----------
async function setWelcomeImage(guildId, name, buffer) {
  await col('line_images').updateOne({ _id: `welcome:${guildId}` }, { $set: { name, data: buffer } }, { upsert: true });
  await setSetting(guildId, 'welcome_file', name);
  forget('line', `welcome:${guildId}`);
}
async function removeWelcomeImage(guildId) {
  await col('line_images').deleteOne({ _id: `welcome:${guildId}` });
  await setSetting(guildId, 'welcome_file', null);
  forget('line', `welcome:${guildId}`);
}
async function getWelcomeImage(guildId) {
  const key = `welcome:${guildId}`;
  const hit = cached('line', key);
  if (hit) return hit.value;
  const doc = await col('line_images').findOne({ _id: key });
  return remember('line', key, doc ? { name: doc.name, buffer: toBuffer(doc.data) } : null);
}

// ---------- rooms ----------
/** Old rooms had a single mention_role_id and no `enabled` flag. */
function normalizeRoom(doc) {
  if (!doc) return doc;
  return {
    ...doc,
    mention_role_ids: doc.mention_role_ids ?? (doc.mention_role_id ? [doc.mention_role_id] : []),
    enabled: doc.enabled !== false,
  };
}

async function upsertRoom(r) {
  const set = {
    guild_id: r.guild_id,
    mention_type: r.mention_type,
    mention_role_ids: r.mention_role_ids ?? [],
    category_id: r.category_id,
  };
  const onInsert = { channel_id: r.channel_id, webhook_id: null, webhook_token: null, created_at: Date.now() };
  for (const key of ['enabled', 'line_file']) {
    if (r[key] !== undefined) set[key] = r[key];
    else onInsert[key] = key === 'enabled' ? false : null; // new rooms start as drafts
  }
  await col('rooms').updateOne({ _id: r.channel_id }, { $set: set, $setOnInsert: onInsert }, { upsert: true });
  forget('rooms', r.channel_id);
}

async function setRoomEnabled(channelId, enabled) {
  await col('rooms').updateOne({ _id: channelId }, { $set: { enabled } });
  forget('rooms', channelId);
}

async function getRoom(channelId) {
  const hit = cached('rooms', channelId);
  if (hit) return hit.value;
  return remember('rooms', channelId, normalizeRoom(await col('rooms').findOne({ _id: channelId })));
}

async function listRooms(guildId) {
  return (await col('rooms').find({ guild_id: guildId }).sort({ created_at: 1 }).toArray()).map(normalizeRoom);
}

async function deleteRoom(channelId) {
  const res = await col('rooms').deleteOne({ _id: channelId });
  await col('line_images').deleteOne({ _id: `room:${channelId}` });
  forget('rooms', channelId);
  forget('line', `room:${channelId}`);
  return res.deletedCount > 0;
}

async function setRoomWebhook(channelId, id, token) {
  await col('rooms').updateOne({ _id: channelId }, { $set: { webhook_id: id, webhook_token: token } });
  forget('rooms', channelId);
}

// per-room separator image (overrides the server-wide one)
async function setRoomLine(channelId, name, buffer) {
  await col('line_images').updateOne({ _id: `room:${channelId}` }, { $set: { name, data: buffer } }, { upsert: true });
  await col('rooms').updateOne({ _id: channelId }, { $set: { line_file: name } });
  forget('line', `room:${channelId}`);
  forget('rooms', channelId);
}

async function removeRoomLine(channelId) {
  await col('line_images').deleteOne({ _id: `room:${channelId}` });
  await col('rooms').updateOne({ _id: channelId }, { $set: { line_file: null } });
  forget('line', `room:${channelId}`);
  forget('rooms', channelId);
}

async function getRoomLine(channelId) {
  const key = `room:${channelId}`;
  const hit = cached('line', key);
  if (hit) return hit.value;
  const doc = await col('line_images').findOne({ _id: key });
  return remember('line', key, doc ? { name: doc.name, buffer: toBuffer(doc.data) } : null);
}

// ---------- bypass roles ----------
async function addBypass(guildId, roleId) {
  const res = await col('bypass_roles').updateOne(
    { guild_id: guildId, role_id: roleId },
    { $setOnInsert: { guild_id: guildId, role_id: roleId } },
    { upsert: true },
  );
  forget('bypass', guildId); forget('whitelist', guildId);
  return res.upsertedCount > 0;
}

async function removeBypass(guildId, roleId) {
  const res = await col('bypass_roles').deleteOne({ guild_id: guildId, role_id: roleId });
  forget('bypass', guildId); forget('whitelist', guildId);
  return res.deletedCount > 0;
}

async function listBypass(guildId) {
  const hit = cached('bypass', guildId);
  if (hit) return hit.value;
  const rows = await col('bypass_roles').find({ guild_id: guildId }).toArray();
  return remember('bypass', guildId, rows.map((r) => r.role_id));
}

// ---------- whitelist ----------
// kind: 'bypass'  -> the member's posts are ignored completely (never deleted)
//       'mention' -> the member may mention roles / members; the post is still re-posted
// target_type: 'role' | 'user'.  Old /bypass roles (bypass_roles collection) count as kind 'bypass'.
const wlId = (g, kind, type, id) => `${g}:${kind}:${type}:${id}`;

async function addWhitelist(guildId, kind, targetType, targetId) {
  const res = await col('whitelist').updateOne(
    { _id: wlId(guildId, kind, targetType, targetId) },
    { $setOnInsert: { guild_id: guildId, kind, target_type: targetType, target_id: targetId, at: Date.now() } },
    { upsert: true },
  );
  forget('whitelist', guildId);
  return res.upsertedCount > 0;
}

async function removeWhitelist(guildId, kind, targetType, targetId) {
  const res = await col('whitelist').deleteOne({ _id: wlId(guildId, kind, targetType, targetId) });
  let removed = res.deletedCount > 0;
  if (kind === 'bypass' && targetType === 'role') removed = (await removeBypass(guildId, targetId)) || removed;
  forget('whitelist', guildId);
  return removed;
}

/** { bypass: { roles:Set, users:Set }, mention: { roles:Set, users:Set } } */
async function getWhitelist(guildId) {
  const hit = cached('whitelist', guildId);
  if (hit) return hit.value;
  const rows = await col('whitelist').find({ guild_id: guildId }).toArray();
  const wl = { bypass: { roles: new Set(), users: new Set() }, mention: { roles: new Set(), users: new Set() } };
  for (const r of rows) wl[r.kind]?.[r.target_type === 'role' ? 'roles' : 'users'].add(r.target_id);
  for (const id of await listBypass(guildId)) wl.bypass.roles.add(id); // legacy /bypass roles
  return remember('whitelist', guildId, wl);
}

// ---------- posts (bot control message -> original author) ----------
async function addPost(p) {
  await col('posts').insertOne({
    _id: p.message_id, status: 'open', sold_by: null,
    post_message_ids: [], line_message_id: null, content: '', attachment_names: [],
    ...p, created_at: Date.now(),
  });
}
const updatePost = (messageId, fields) => col('posts').updateOne({ _id: messageId }, { $set: fields });
const getPost = (messageId) => col('posts').findOne({ _id: messageId });

/** true only for the call that actually marked it sold. */
async function markPostSold(messageId, by) {
  const res = await col('posts').updateOne(
    { _id: messageId, status: 'open' },
    { $set: { status: 'sold', sold_by: by, sold_at: Date.now() } },
  );
  return res.matchedCount > 0;
}

// ---------- tickets ----------
/** Short searchable code, e.g. TR-K7QM-2XWD (no look-alike characters). */
function genCode(prefix) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = require('crypto').randomBytes(8);
  const pick = (from) => [...bytes.subarray(from, from + 4)].map((b) => alphabet[b % alphabet.length]).join('');
  return `${prefix}-${pick(0)}-${pick(4)}`;
}

async function nextTicketId() {
  const doc = await col('counters').findOneAndUpdate(
    { _id: 'tickets' },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after', includeResultMetadata: false },
  );
  return doc.seq;
}

async function createTicket(t) {
  const id = await nextTicketId();
  const now = Date.now();
  const doc = {
    _id: id, id,
    author_id: null, post_id: null, post_url: null,
    ...t,
    status: 'open', close_reason: null, closed_by: null,
    created_at: now, closed_at: null, last_activity: now,
    rating: null, rating_comment: null,
    seller_rating: null, seller_comment: null,
    claimed_by: null, answers: null, notes: [], reminded: false, close_key: null,
    code: genCode('TR'),
  };
  await col('tickets').insertOne(doc);
  openChannels.set(doc.channel_id, now);
  return doc;
}

const getTicket = (id) => col('tickets').findOne({ _id: id });
const updateTicket = (id, fields) => col('tickets').updateOne({ _id: id }, { $set: fields });

async function addNote(id, note) {
  const t = await getTicket(id);
  const notes = [...(t?.notes ?? []), note];
  await updateTicket(id, { notes });
  return notes.length;
}
const getTicketByChannel = (channelId) => col('tickets').findOne({ channel_id: channelId }, { sort: { _id: -1 } });
const findOpenTicket = (guildId, customerId, postId, type) =>
  col('tickets').findOne({ guild_id: guildId, customer_id: customerId, post_id: postId, type, status: 'open' });
const countOpenByUser = (guildId, customerId) =>
  col('tickets').countDocuments({ guild_id: guildId, customer_id: customerId, status: 'open' });

/** Called for every message outside product rooms; only writes for open ticket channels, at most once a minute. */
function touchTicket(channelId) {
  const last = openChannels.get(channelId);
  if (last === undefined) return;
  const now = Date.now();
  if (now - last < 60_000) return;
  openChannels.set(channelId, now);
  col('tickets')
    .updateMany({ channel_id: channelId, status: 'open' }, { $set: { last_activity: now, reminded: false } })
    .catch((e) => console.error('[db.touchTicket]', e.message));
}

/** Premium ticket priority: 'normal' | 'high' | 'urgent'. */
async function setTicketPriority(channelId, priority) {
  await col('tickets').updateMany({ channel_id: channelId, status: 'open' }, { $set: { priority } });
}

/** Atomic: true only for the caller that actually closed it. */
async function closeTicket(id, reason, closedBy, key = 'other') {
  const doc = await col('tickets').findOneAndUpdate(
    { _id: id, status: 'open' },
    { $set: { status: 'closed', close_reason: reason, closed_by: closedBy, close_key: key, closed_at: Date.now() } },
    { returnDocument: 'after', includeResultMetadata: false },
  );
  if (doc) openChannels.delete(doc.channel_id);
  return !!doc;
}

async function markChannelDeleted(channelId) {
  openChannels.delete(channelId);
  await col('tickets').updateMany(
    { channel_id: channelId, status: 'open' },
    { $set: { status: 'closed', close_reason: 'Channel deleted', closed_at: Date.now() } },
  );
}

async function setRating(id, rating, comment) {
  const res = await col('tickets').updateOne(
    { _id: id, rating: null },
    { $set: { rating, rating_comment: comment || null } },
  );
  return res.matchedCount > 0;
}

async function setSellerRating(id, rating, comment) {
  const res = await col('tickets').updateOne(
    { _id: id, seller_rating: null },
    { $set: { seller_rating: rating, seller_comment: comment || null } },
  );
  return res.matchedCount > 0;
}

const markReminded = (id) => updateTicket(id, { reminded: true });

/** { close: tickets past the limit, remind: tickets about to be closed (reminder not sent yet) } */
async function staleTickets(now) {
  const guilds = await col('settings').find({ auto_close_hours: { $gt: 0 } }).toArray();
  const close = [];
  const remind = [];
  for (const g of guilds) {
    const limit = g.auto_close_hours * 3_600_000;
    const lead = Math.min(3_600_000, limit / 2); // remind 1h before (or halfway for very short limits)
    close.push(...(await col('tickets')
      .find({ guild_id: g._id, status: 'open', last_activity: { $lt: now - limit } }).toArray()));
    remind.push(...(await col('tickets')
      .find({
        guild_id: g._id, status: 'open', reminded: { $ne: true },
        last_activity: { $lt: now - (limit - lead), $gte: now - limit },
      }).toArray()));
  }
  return { close, remind };
}

/** Open, unclaimed tickets past their server's SLA that nobody was told about yet. */
async function slaTickets(now, guildIds) {
  if (!guildIds.length) return [];
  const guilds = await col('settings').find({ _id: { $in: guildIds }, sla_hours: { $gt: 0 } }).toArray();
  const out = [];
  for (const g of guilds) {
    out.push(...(await col('tickets')
      .find({ guild_id: g._id, status: 'open', claimed_by: null, sla_notified: { $ne: true }, created_at: { $lt: now - g.sla_hours * 3_600_000 } })
      .toArray()).map((tk) => ({ ...tk, _settings: g })));
  }
  return out;
}
const markSlaNotified = (id) => updateTicket(id, { sla_notified: true });

// ---------- warnings ----------
async function nextId(name) {
  const doc = await col('counters').findOneAndUpdate(
    { _id: name }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after', includeResultMetadata: false },
  );
  return doc.seq;
}

async function createWarning(w) {
  const id = await nextId('warnings');
  const now = Date.now();
  const doc = {
    _id: id, id, status: 'active', punished_at: null, source: 'manual',
    reason: null, post_id: null, post_url: null, content: null,
    ...w, created_at: now,
    history: [{ action: 'created', by: w.by, at: now, note: w.reason ?? null }],
  };
  await col('warnings').insertOne(doc);
  return doc;
}
const getWarning = (id) => col('warnings').findOne({ _id: id });
const listWarnings = (guildId, userId) => col('warnings').find({ guild_id: guildId, user_id: userId }).sort({ created_at: 1 }).toArray();

/** Warnings that currently count toward the limit. */
async function countedWarnings(guildId, userId, now = Date.now()) {
  const rows = await col('warnings').find({ guild_id: guildId, user_id: userId, status: 'active' }).toArray();
  return rows.filter((w) => !w.punished_at && w.expires_at > now);
}

/** Updates fields and appends a history entry ({ action, by, note }). Returns the new document. */
async function updateWarning(id, fields, entry) {
  const w = await getWarning(id);
  if (!w) return null;
  const history = entry ? [...(w.history ?? []), { ...entry, at: Date.now() }] : w.history;
  await col('warnings').updateOne({ _id: id }, { $set: { ...fields, history } });
  return { ...w, ...fields, history };
}

async function expireDueWarnings(now) {
  const due = await col('warnings').find({ status: 'active', expires_at: { $lt: now } }).toArray();
  for (const w of due) await updateWarning(w.id, { status: 'expired', expired_at: now }, { action: 'expired', by: 'auto' });
  return due;
}
const markPunished = (ids, at) => col('warnings').updateMany({ _id: { $in: ids } }, { $set: { punished_at: at } });

// ---------- reports ----------
async function createReport(r) {
  const id = await nextId('reports');
  const doc = { _id: id, id, ...r, created_at: Date.now() };
  await col('reports').insertOne(doc);
  return doc;
}
const findReport = (guildId, postId, reporterId) => col('reports').findOne({ guild_id: guildId, post_id: postId, reporter_id: reporterId });
const lastReportBy = (guildId, reporterId) => col('reports').findOne({ guild_id: guildId, reporter_id: reporterId }, { sort: { created_at: -1 } });
const countReportsSince = (guildId, reporterId, since) =>
  col('reports').countDocuments({ guild_id: guildId, reporter_id: reporterId, created_at: { $gte: since } });
const listReportsAgainst = (guildId, userId) => col('reports').find({ guild_id: guildId, author_id: userId }).sort({ created_at: 1 }).toArray();

// ---------- logs (every log line is also kept in the database) ----------
async function addLog(guildId, category, text) {
  await col('logs').insertOne({ guild_id: guildId, category, text: String(text).slice(0, 4000), at: Date.now() });
}

// ---------- transcripts (looked up by ticket code) ----------
async function saveTranscript(code, guildId, ticketId, buffer, name) {
  await col('transcripts').updateOne(
    { _id: code },
    { $set: { guild_id: guildId, ticket_id: ticketId, name, data: buffer, saved_at: Date.now() } },
    { upsert: true },
  );
}
async function getTranscript(code) {
  const doc = await col('transcripts').findOne({ _id: code });
  return doc ? { guild_id: doc.guild_id, ticket_id: doc.ticket_id, name: doc.name, buffer: toBuffer(doc.data) } : null;
}
const getTicketByCode = (code) => col('tickets').findOne({ code });

// ---------- blacklist ----------
const blKey = (g, u) => `${g}:${u}`;
const addBlacklist = (guildId, userId, reason, by) =>
  col('blacklist').updateOne(
    { _id: blKey(guildId, userId) },
    { $set: { guild_id: guildId, user_id: userId, reason: reason || null, by, at: Date.now() } },
    { upsert: true },
  );
const removeBlacklist = async (g, u) => (await col('blacklist').deleteOne({ _id: blKey(g, u) })).deletedCount > 0;
const getBlacklist = (g, u) => col('blacklist').findOne({ _id: blKey(g, u) });
const listBlacklist = (g) => col('blacklist').find({ guild_id: g }).sort({ at: 1 }).toArray();

// ---------- global blacklist (bot owner only: blocks a user in every server) ----------
let globalBans = null; // Map userId -> row, reloaded every minute
let globalBansAt = 0;
async function loadGlobalBans() {
  if (globalBans && Date.now() - globalBansAt < 60_000) return globalBans;
  const rows = await col('global_blacklist').find({}).toArray();
  globalBans = new Map(rows.map((r) => [r._id, r]));
  globalBansAt = Date.now();
  return globalBans;
}
const getGlobalBan = async (userId) => (await loadGlobalBans()).get(userId) ?? null;
async function addGlobalBan(userId, reason, by) {
  await col('global_blacklist').updateOne({ _id: userId }, { $set: { user_id: userId, reason: reason || null, by, at: Date.now() } }, { upsert: true });
  globalBans = null;
}
async function removeGlobalBan(userId) {
  const res = await col('global_blacklist').deleteOne({ _id: userId });
  globalBans = null;
  return res.deletedCount > 0;
}
const listGlobalBans = async () => [...(await loadGlobalBans()).values()].sort((a, b) => a.at - b.at);

// ---------- seller ----------
async function sellerStats(guildId, userId) {
  const posts = await col('posts').find({ guild_id: guildId, author_id: userId }, { projection: { status: 1 } }).toArray();
  const tickets = await col('tickets')
    .find({ guild_id: guildId, author_id: userId, type: 'order' }, { projection: { close_key: 1, status: 1, seller_rating: 1 } })
    .toArray();
  const rated = tickets.filter((t) => t.seller_rating != null);
  return {
    posts: posts.length,
    sold: posts.filter((p) => p.status === 'sold').length,
    orders: tickets.length,
    completed: tickets.filter((t) => t.close_key === 'completed').length,
    rating: { avg: rated.length ? rated.reduce((s, t) => s + t.seller_rating, 0) / rated.length : null, n: rated.length },
  };
}

async function stats(guildId) {
  const rows = await col('tickets')
    .find({ guild_id: guildId }, { projection: { status: 1, rating: 1, closed_by: 1, close_reason: 1, claimed_by: 1 } })
    .toArray();

  const open = rows.filter((r) => r.status === 'open').length;
  const rated = rows.filter((r) => r.rating != null);
  const tally = (key, skip) => {
    const m = new Map();
    for (const r of rows) {
      const v = r[key];
      if (v == null || v === skip) continue;
      m.set(v, (m.get(v) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };

  return {
    totals: { total: rows.length, open, closed: rows.length - open },
    rating: { avg: rated.length ? rated.reduce((s, r) => s + r.rating, 0) / rated.length : null, n: rated.length },
    topStaff: tally('closed_by', 'auto').slice(0, 3).map(([closed_by, c]) => ({ closed_by, c })),
    reasons: tally('close_reason').slice(0, 5).map(([close_reason, c]) => ({ close_reason, c })),
    claimers: tally('claimed_by').slice(0, 3).map(([claimed_by, c]) => ({ claimed_by, c })),
  };
}

/** Used when the bot is removed from a guild. */
/** Top sellers by completed orders since `since` (ms). Ties: higher rating, then more orders. */
async function topSellers(guildId, since, limit = 10) {
  const rows = await col('tickets')
    .find({ guild_id: guildId, type: 'order', author_id: { $ne: null }, created_at: { $gte: since } },
      { projection: { author_id: 1, close_key: 1, seller_rating: 1 } })
    .toArray();
  const by = new Map();
  for (const r of rows) {
    const s = by.get(r.author_id) ?? { user_id: r.author_id, orders: 0, completed: 0, sum: 0, n: 0 };
    s.orders += 1;
    if (r.close_key === 'completed') s.completed += 1;
    if (r.seller_rating != null) { s.sum += r.seller_rating; s.n += 1; }
    by.set(r.author_id, s);
  }
  return [...by.values()]
    .map((s) => ({ user_id: s.user_id, orders: s.orders, completed: s.completed, avg: s.n ? s.sum / s.n : null, n: s.n }))
    .sort((a, b) => b.completed - a.completed || (b.avg ?? 0) - (a.avg ?? 0) || b.orders - a.orders)
    .slice(0, limit);
}

/** Ticket numbers for the Premium /analytics report. */
async function analytics(guildId, since) {
  const rows = await col('tickets')
    .find({ guild_id: guildId, created_at: { $gte: since } },
      { projection: { type: 1, status: 1, created_at: 1, closed_at: 1, close_key: 1, rating: 1 } })
    .toArray();
  const closed = rows.filter((r) => r.status === 'closed');
  const rated = rows.filter((r) => r.rating != null);
  const times = closed.filter((r) => r.closed_at).map((r) => r.closed_at - r.created_at);
  const perDay = {};
  const perHour = new Array(24).fill(0);
  for (const r of rows) {
    const d = new Date(r.created_at);
    const key = d.toISOString().slice(0, 10);
    perDay[key] = (perDay[key] ?? 0) + 1;
    perHour[d.getUTCHours()] += 1;
  }
  return {
    opened: rows.length,
    orders: rows.filter((r) => r.type === 'order').length,
    support: rows.filter((r) => r.type === 'support').length,
    open: rows.length - closed.length,
    closed: closed.length,
    completed: closed.filter((r) => r.close_key === 'completed').length,
    rating: { avg: rated.length ? rated.reduce((s, r) => s + r.rating, 0) / rated.length : null, n: rated.length },
    avgCloseMs: times.length ? times.reduce((s, x) => s + x, 0) / times.length : null,
    perDay,
    busiestHour: rows.length ? perHour.indexOf(Math.max(...perHour)) : null,
  };
}

/** Servers that asked for a leaderboard channel. */
async function leaderboardGuilds() {
  const rows = await col('settings').find({ leaderboard_channel_id: { $ne: null } }, { projection: { _id: 1 } }).toArray();
  return rows.map((r) => r._id);
}

// ---------- audit log (Premium) ----------
const AUDIT_KEEP_MS = 365 * 86_400_000;
const addAudit = (e) => col('audit_log').insertOne({ ...e, at: Date.now(), exp: new Date(Date.now() + AUDIT_KEEP_MS) });
async function listAudit(guildId, { userId = null, skip = 0, limit = 10 } = {}) {
  const filter = { guild_id: guildId, ...(userId ? { user_id: userId } : {}) };
  const [rows, total] = await Promise.all([
    col('audit_log').find(filter).sort({ at: -1 }).skip(skip).limit(limit).toArray(),
    col('audit_log').countDocuments(filter),
  ]);
  return { rows, total };
}

// ---------- premium (plan per server; see src/premium.js) ----------
async function getPremium(guildId) {
  const hit = cached('premium', guildId);
  if (hit) return hit.value;
  return remember('premium', guildId, await col('premium').findOne({ _id: guildId }));
}
async function setPremium(guildId, { expiresAt = null, by = null, note = null }) {
  const now = Date.now();
  await col('premium').updateOne(
    { _id: guildId },
    { $set: { guild_id: guildId, expires_at: expiresAt, granted_by: by, note, updated_at: now }, $setOnInsert: { created_at: now } },
    { upsert: true },
  );
  forget('premium', guildId);
}
async function clearPremium(guildId) {
  const r = await col('premium').deleteOne({ _id: guildId });
  forget('premium', guildId);
  return r.deletedCount > 0;
}
const listPremium = () => col('premium').find({}).sort({ updated_at: -1 }).toArray();
async function activePremiumGuildIds(now = Date.now()) {
  const rows = await col('premium').find({ $or: [{ expires_at: null }, { expires_at: { $gt: now } }] }, { projection: { _id: 1 } }).toArray();
  return rows.map((r) => r._id);
}
/** Free plan: transcripts older than the cutoff are removed, except for the servers in keepGuildIds. */
async function purgeTranscripts(cutoff, keepGuildIds) {
  return (await col('transcripts').deleteMany({ saved_at: { $lt: cutoff }, guild_id: { $nin: keepGuildIds } })).deletedCount;
}

async function deleteGuildData(guildId) {
  const open = await col('tickets').find({ guild_id: guildId, status: 'open' }, { projection: { channel_id: 1 } }).toArray();
  for (const t of open) openChannels.delete(t.channel_id);
  const rooms = await col('rooms').find({ guild_id: guildId }, { projection: { _id: 1 } }).toArray();
  for (const r of rooms) forget('rooms', r._id);

  await Promise.all([
    col('tickets').deleteMany({ guild_id: guildId }),
    col('posts').deleteMany({ guild_id: guildId }),
    col('rooms').deleteMany({ guild_id: guildId }),
    col('bypass_roles').deleteMany({ guild_id: guildId }),
    col('reps').deleteMany({ guild_id: guildId }),
    col('coupons').deleteMany({ guild_id: guildId }),
    col('whitelist').deleteMany({ guild_id: guildId }),
    col('blacklist').deleteMany({ guild_id: guildId }),
    col('warnings').deleteMany({ guild_id: guildId }),
    col('reports').deleteMany({ guild_id: guildId }),
    col('logs').deleteMany({ guild_id: guildId }),
    col('audit_log').deleteMany({ guild_id: guildId }),
    col('transcripts').deleteMany({ guild_id: guildId }),
    col('line_images').deleteOne({ _id: guildId }),
    col('line_images').deleteOne({ _id: `welcome:${guildId}` }),
    col('settings').deleteOne({ _id: guildId }),
  ]);
  for (const name of ['settings', 'bypass', 'line', 'whitelist']) forget(name, guildId);
}

// ---------- reputation ----------
async function addRep(guildId, sellerId, giverId, text) {
  await col('reps').insertOne({ guild_id: guildId, seller_id: sellerId, giver_id: giverId, text, at: Date.now() });
}
/** Timestamp of the newest rep this giver left for this seller, or 0. */
async function lastRepAt(guildId, sellerId, giverId) {
  const r = await col('reps').findOne({ guild_id: guildId, seller_id: sellerId, giver_id: giverId }, { sort: { at: -1 }, projection: { at: 1 } });
  return r?.at ?? 0;
}
const repCount = (guildId, sellerId) => col('reps').countDocuments({ guild_id: guildId, seller_id: sellerId });

// ---------- coupons (Premium) ----------
/** @returns {Promise<boolean>} false when the code already exists */
async function addCoupon(guildId, c) {
  try {
    await col('coupons').insertOne({ guild_id: guildId, code: c.code, percent: c.percent, max_uses: c.max_uses, used_by: [], expires_at: c.expires_at, created_by: c.created_by, created_at: Date.now() });
    return true;
  } catch (e) { if (e.code === 11000) return false; throw e; }
}
const removeCoupon = async (guildId, code) => (await col('coupons').deleteOne({ guild_id: guildId, code })).deletedCount > 0;
const listCoupons = (guildId) => col('coupons').find({ guild_id: guildId }).sort({ created_at: -1 }).limit(25).toArray();
const getCoupon = (guildId, code) => col('coupons').findOne({ guild_id: guildId, code });
/** Atomic redeem: one use per member, respects the use cap and expiry. Returns the coupon, or null when it cannot be used. */
async function redeemCoupon(guildId, code, userId, now = Date.now()) {
  return col('coupons').findOneAndUpdate(
    {
      guild_id: guildId, code, used_by: { $ne: userId },
      $and: [
        { $or: [{ expires_at: null }, { expires_at: { $gt: now } }] },
        { $or: [{ max_uses: null }, { $expr: { $lt: [{ $size: '$used_by' }, '$max_uses'] } }] },
      ],
    },
    { $push: { used_by: userId } },
    { returnDocument: 'after' },
  );
}

module.exports = {
  addCoupon, removeCoupon, listCoupons, getCoupon, redeemCoupon,
  addRep, lastRepAt, repCount,
  slaTickets, markSlaNotified,
  addAudit, listAudit,
  getGlobalBan, addGlobalBan, removeGlobalBan, listGlobalBans,
  topSellers, analytics, leaderboardGuilds,
  connect, close,
  getSettings, setSetting,
  setLineImage, removeLineImage, getLineImage, setWelcomeImage, removeWelcomeImage, getWelcomeImage,
  upsertRoom, getRoom, listRooms, deleteRoom, setRoomWebhook, setRoomEnabled,
  setRoomLine, removeRoomLine, getRoomLine,
  createWarning, getWarning, listWarnings, countedWarnings, updateWarning, expireDueWarnings, markPunished,
  createReport, findReport, lastReportBy, countReportsSince, listReportsAgainst,
  addLog, saveTranscript, getTranscript, getTicketByCode,
  addBypass, removeBypass, listBypass, addWhitelist, removeWhitelist, getWhitelist,
  addPost, getPost, markPostSold, updatePost,
  addBlacklist, removeBlacklist, getBlacklist, listBlacklist,
  sellerStats, setSellerRating, markReminded, updateTicket, addNote,
  createTicket, setTicketPriority, getTicket, getTicketByChannel, findOpenTicket, countOpenByUser, touchTicket,
  closeTicket, markChannelDeleted, setRating, staleTickets, stats,
  getPremium, setPremium, clearPremium, listPremium, activePremiumGuildIds, purgeTranscripts,
  deleteGuildData,
};
