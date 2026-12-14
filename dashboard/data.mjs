// Data layer used by the dashboard on Cloudflare. It talks to the same MongoDB collections as the
// bot (src/db.js) with the same document shapes, but has no caches: a Worker lives for one
// request, so there is nothing to keep warm. `dbh` is a connected mongodb `Db`.
import plans from '../src/plans.js';
import defaults from '../src/setting-defaults.js';

const { planFor } = plans;
const { SETTING_DEFAULTS } = defaults;

function normalizeRoom(doc) {
  if (!doc) return doc;
  return {
    ...doc,
    mention_role_ids: doc.mention_role_ids ?? (doc.mention_role_id ? [doc.mention_role_id] : []),
    enabled: doc.enabled !== false,
  };
}

/** BSON Binary (or Buffer/Uint8Array) -> Uint8Array */
function toBytes(b) {
  if (b instanceof Uint8Array) return b;
  if (b?.buffer && typeof b.position === 'number') return b.buffer.subarray(0, b.position);
  return new Uint8Array(b?.buffer ?? b);
}

export function makeData(dbh) {
  const col = (name) => dbh.collection(name);
  const wlId = (g, kind, type, id) => `${g}:${kind}:${type}:${id}`;

  return {
    // ---------- plan ----------
    async getPlan(guildId) {
      return planFor(await col('premium').findOne({ _id: guildId }));
    },

    // ---------- settings ----------
    async getSettings(guildId) {
      const doc = await col('settings').findOneAndUpdate(
        { _id: guildId },
        { $setOnInsert: { guild_id: guildId, ...SETTING_DEFAULTS } },
        { upsert: true, returnDocument: 'after', includeResultMetadata: false },
      );
      return { ...SETTING_DEFAULTS, ...doc };
    },
    async setSettings(guildId, changes) {
      const keys = Object.keys(changes);
      for (const k of keys) if (!(k in SETTING_DEFAULTS)) throw new Error(`Unknown setting: ${k}`);
      const rest = Object.fromEntries(Object.entries(SETTING_DEFAULTS).filter(([k]) => !keys.includes(k)));
      await col('settings').updateOne(
        { _id: guildId },
        { $set: changes, $setOnInsert: { guild_id: guildId, ...rest } },
        { upsert: true },
      );
    },

    // ---------- rooms ----------
    async listRooms(guildId) {
      return (await col('rooms').find({ guild_id: guildId }).sort({ created_at: 1 }).toArray()).map(normalizeRoom);
    },
    async getRoom(channelId) {
      return normalizeRoom(await col('rooms').findOne({ _id: channelId }));
    },
    async upsertRoom(r) {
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
    },
    async setRoomEnabled(channelId, enabled) {
      await col('rooms').updateOne({ _id: channelId }, { $set: { enabled } });
    },
    async deleteRoom(channelId) {
      const res = await col('rooms').deleteOne({ _id: channelId });
      await col('line_images').deleteOne({ _id: `room:${channelId}` });
      return res.deletedCount > 0;
    },

    // ---------- whitelist ----------
    async getWhitelist(guildId) {
      const rows = await col('whitelist').find({ guild_id: guildId }).toArray();
      const wl = { bypass: { roles: new Set(), users: new Set() }, mention: { roles: new Set(), users: new Set() } };
      for (const r of rows) wl[r.kind]?.[r.target_type === 'role' ? 'roles' : 'users'].add(r.target_id);
      const legacy = await col('bypass_roles').find({ guild_id: guildId }).toArray(); // old /bypass roles
      for (const r of legacy) wl.bypass.roles.add(r.role_id);
      return wl;
    },
    async addWhitelist(guildId, kind, type, id) {
      await col('whitelist').updateOne(
        { _id: wlId(guildId, kind, type, id) },
        { $setOnInsert: { guild_id: guildId, kind, target_type: type, target_id: id, at: Date.now() } },
        { upsert: true },
      );
    },
    async removeWhitelist(guildId, kind, type, id) {
      await col('whitelist').deleteOne({ _id: wlId(guildId, kind, type, id) });
      if (kind === 'bypass' && type === 'role') await col('bypass_roles').deleteMany({ guild_id: guildId, role_id: id });
    },

    // ---------- tickets / stats ----------
    async stats(guildId) {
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
    },
    recentTickets(guildId, limit = 30) {
      return col('tickets')
        .find({ guild_id: guildId }, { projection: { id: 1, code: 1, status: 1, customer_id: 1, author_id: 1, type: 1, rating: 1, close_reason: 1, claimed_by: 1, created_at: 1, closed_at: 1 } })
        .sort({ created_at: -1 }).limit(limit).toArray();
    },
    async getTranscript(code) {
      const doc = await col('transcripts').findOne({ _id: code });
      return doc ? { guild_id: doc.guild_id, ticket_id: doc.ticket_id, name: doc.name, bytes: toBytes(doc.data) } : null;
    },
  };
}

/** Dashboard sessions. The cookie holds a random id; only its SHA-256 is stored, with a TTL index. */
export function makeSessions(dbh, { ttlMs }) {
  const col = dbh.collection('dash_sessions');
  let indexed = false;
  const hash = async (sid) => {
    const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sid));
    return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
  };
  return {
    async create(sid, data) {
      if (!indexed) { await col.createIndex({ exp: 1 }, { expireAfterSeconds: 0 }); indexed = true; }
      await col.insertOne({ _id: await hash(sid), ...data, exp: new Date(Date.now() + ttlMs) });
    },
    async get(sid) {
      if (!sid) return null;
      const doc = await col.findOne({ _id: await hash(sid) });
      return doc && doc.exp.getTime() > Date.now() ? doc : null; // the TTL monitor can lag up to a minute
    },
    async delete(sid) {
      if (sid) await col.deleteOne({ _id: await hash(sid) });
    },
  };
}
