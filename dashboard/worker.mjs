// Glue for Cloudflare Pages Functions: one MongoDB connection per request (Workers cannot reuse
// sockets between requests), closed after the response is sent.
import { MongoClient } from 'mongodb';
import { createHandler, newCache } from './core.mjs';
import { makeData, makeSessions } from './data.mjs';
import { makeDiscord } from './discord.mjs';
import invite from '../src/invite.js';

const SESSION_MS = 7 * 24 * 3600 * 1000;
const cache = newCache(); // survives between requests that hit the same isolate

const REQUIRED = ['DISCORD_TOKEN', 'CLIENT_ID', 'DISCORD_CLIENT_SECRET', 'MONGODB_URI'];

export async function serve({ request, env, waitUntil }) {
  const missing = REQUIRED.filter((k) => !env[k]);
  if (missing.length) {
    console.error('Dashboard is missing settings:', missing.join(', '));
    return new Response(JSON.stringify({ error: 'not_configured' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
  }

  const baseUrl = (env.DASHBOARD_URL || new URL(request.url).origin).replace(/\/+$/, '');
  const config = { baseUrl, clientId: env.CLIENT_ID, inviteUrl: invite.inviteUrl(env.CLIENT_ID) };
  const discord = makeDiscord({ token: env.DISCORD_TOKEN, clientId: env.CLIENT_ID, clientSecret: env.DISCORD_CLIENT_SECRET });

  // Connect only when a handler first touches the database, so login redirects and unauthenticated
  // calls never pay for a connection.
  let client;
  let dbh;
  const lazy = (build) => {
    let made;
    return new Proxy({}, {
      get: (_, name) => name === 'then' ? undefined : async (...args) => {
        if (!dbh) { client = new MongoClient(env.MONGODB_URI, { serverSelectionTimeoutMS: 10_000 }); await client.connect(); dbh = client.db(env.MONGODB_DB || 'orderly'); }
        made ??= build(dbh);
        return made[name](...args);
      },
    });
  };
  const data = lazy((d) => makeData(d));
  const sessions = lazy((d) => makeSessions(d, { ttlMs: SESSION_MS }));

  const handle = createHandler({ data, sessions, discord, config, cache });
  try {
    return await handle(request);
  } finally {
    if (client) waitUntil(client.close().catch(() => {}));
  }
}
