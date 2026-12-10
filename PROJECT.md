# Orderly — project handoff (read this first)

> Purpose: let a new chat/agent understand the whole project in a few minutes and continue the work.
> Owner: Discord `joox.10` (Egyptian Arabic speaker — answer him in Egyptian Arabic, short and clear).
> Support server: https://discord.gg/pWtsJxC4qH · Version: **1.4.0** (see `package.json`)

## 1. What it is
**Orderly** — a public, multi-server Discord sales / ticket bot (JavaScript, discord.js v14, **Components V2**, MongoDB Atlas).
Flow: a member posts in a *product room* → the bot deletes the post and re-publishes it through a webhook (their name/avatar) with the
configured mention, plus **Order Now / Support / Warn / Sold** buttons and an optional separator-line image → *Order Now* opens a private
ticket (category per room) with the seller + support role → support tools (claim, add/remove member, rename, transfer, close with a reason)
→ transcript (searchable code `TR-XXXX-XXXX`) → customer rates the service and the seller.
Extras: warnings & reports system, whitelist (two types, roles + members), banned words, post cooldown, auto-close, form questions before ordering,
customizable messages, per-server language (English default / Arabic), seller card image, optional ticket welcome image, ops log channel.

## 2. Hosting & workflow (IMPORTANT)
- Hosted on **bot-hosting.net** (Free plan, Node 26). Deployment id: `ed056058-f87d-4f71-9be9-6c440767f61d`. Start: `npm install` then `node src/index.js`.
- The owner wants changes applied **directly on the host** through the Bot-Hosting MCP tools (not by sending zips):
  `files_write / files_writeMany / files_editMany`, `deployments_shell` (sed/node, no outbound network), `deployments_power` (restart, `waitSeconds` max 45),
  `deployments_logs`, `env_set`, `packages_add`. After a restart, ALWAYS confirm in the logs: `Logged in as Orderly#6252 — N server(s), 27 commands` and `Slash commands synced: 27 (global)`.
  A "Bad Gateway" answer from restart can be spurious — read the logs.
- Keep the local copy and the host identical: compare `md5sum` per file (host shell vs local) after each push.
- Never print `.env` secrets. The Discord token and the Atlas password were exposed in an early chat → remind the owner to **reset both**.
- Env vars on the host: `DISCORD_TOKEN, CLIENT_ID, MONGODB_URI, MONGODB_DB, OWNER_ID?, DEV_GUILD_ID?, OPS_LOG_CHANNEL_ID=1574033349335322644` (the owner's logs room).
- Sandbox limits: no GitHub access (no linked account), curl uploads are blocked by the proxy; Bash has no npm installs. `sharp` exists globally at `/opt/npm-tools/node_modules` (use `NODE_PATH`) for local card tests.

## 3. Layout (`src/`)
- `index.js` boot: client, command loader, presence (Listening `/help` ⇄ Watching "N servers"), auto-registers slash commands on every ClientReady (`registerCommands.js`, global; `DEV_GUILD_ID` = instant per-guild), ops log hooks (online, guild join/leave, unhandled errors).
- `config.js` env + `SUPPORT_URL` + `inviteUrl(clientId)` (invite permission bitfield lives here).
- `db.js` MongoDB layer + TTL caches. Collections: settings, rooms, posts, tickets, warnings, reports, logs, transcripts, blacklist, whitelist, bypass_roles (legacy), counters, line_images (also holds `room:<channelId>` and `welcome:<guildId>` images).
- `i18n.js` + `locales/{en,ar}/*.js` (core, rooms, warnings, help — merged by `index.js`). `t = await i18n.forGuild(id)` → `t('key', {vars})`. English is the fallback. **Every string lives in locales**; `node scripts/check-i18n.js` must print `✓ i18n OK` (checks both languages + placeholders).
- `commands/*.js` (27): one file per slash command (`data` + `execute`, optional `onModal/onMenu`). Descriptions are English. Public replies: `/help /seller /stats /rooms /ping`; the rest ephemeral.
- `features/` productRoom (post replace), rooms, tickets, rating, seller (Sold button), warnings, postView, sweeper (auto-close/expiry).
- `handlers/` messages.js (product-room pipeline), interactions.js (router + error → opsLog).
- `utils/` ui.js (all Components V2 builders, ticket panel), messages.js (customizable texts), perms.js, logger.js (per-category log channels), transcript.js, alerts.js (permission failures → owner DM + opsLog), **opsLog.js** (ops channel), **card.js** (seller card PNG: SVG→PNG via `sharp`, lazy-loaded, text fallback if missing), queue.js.
- `emojis.js` every emoji in one place (owner can swap for custom ones).

## 4. Key behaviours / decisions
- No admin exemption in product rooms: whitelist only. Whitelist types: `bypass` (post ignored, not deleted) and `mention` (may ping roles/members, post still re-published); roles AND members; `@everyone/@here` never allowed; member mentions blocked for non-whitelisted.
- Components V2: 4000-char text limit (posts are split), webhook App posts with a legacy fallback (error 50035).
- Rooms start as a **draft** with a preview + confirm button; `/rooms` shows health/problems.
- Ticket welcome image: `/welcome-image` stores the image in Mongo; at ticket creation it is attached to the panel message and `ticket.welcome_image` records the filename (only tickets created with it reference `attachment://…`, so old tickets never break).
- Seller card: `/seller` renders a 920×320 PNG (avatar, name, posts/sold/orders/completed, stars); labels in the server language; falls back to text.
- Ops log: errors (throttled 5 min per message), bot online, joined/left server, missing-permission alerts → channel `OPS_LOG_CHANNEL_ID`.

## 5. Testing (offline — no real Discord/Atlas available in the sandbox)
Scratchpad harness (stubs for discord.js/mongodb) — may need recreating: `test-new.js` (flows), `smoke.js` (all commands load), `test-v14.js` (v1.4 features). The stub makes `toJSON()` return `{}` so assertions are structural only.
**Nothing has been verified on real Discord yet** — the first real-server pass should check: `/help` menu + buttons, `/seller` image, `/ping`, `/welcome-image` + a new ticket, whitelist behaviour, ops-log channel messages, `/language`.

## 6. Pending / ideas
- Upload the repo to GitHub (owner does it; no access here) and enable GitHub Pages from `/docs`; put real URLs for TOS/Privacy into `docs/DEVELOPER_PORTAL.md` (English app description is there).
- Message Content intent must be ON in the Developer Portal. Global commands can take up to ~1 hour to show.
- Possible next: `/welcome` for new-member greetings (not requested), more languages, dashboard, Arabic RTL polish on the seller card.
