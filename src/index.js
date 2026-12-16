const fs = require('fs');
const path = require('path');
const { Client, GatewayIntentBits, Collection, Events, ActivityType } = require('discord.js');
const cfg = require('./config');
const db = require('./db');
const onMessage = require('./handlers/messages');
const onInteraction = require('./handlers/interactions');
const startSweeper = require('./features/sweeper');
const alerts = require('./utils/alerts');
const opsLog = require('./utils/opsLog');
const { registerCommands } = require('./registerCommands');

if (!cfg.token) {
  console.error('DISCORD_TOKEN is missing. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

const client = new Client({
  // MessageContent is a privileged intent: enable it in the Developer Portal (Bot > Privileged Gateway Intents).
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
});

client.commands = new Collection();
const dir = path.join(__dirname, 'commands');
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.js'))) {
  const cmd = require(path.join(dir, file));
  client.commands.set(cmd.data.name, cmd);
}

client.once(Events.ClientReady, (c) => {
  console.log(`✅ Logged in as ${c.user.tag} — ${c.guilds.cache.size} server(s), ${client.commands.size} commands`);
  // status rotates every minute: users + servers, /help, dashboard link
  const presences = () => {
    const users = c.guilds.cache.reduce((n, g) => n + (g.memberCount ?? 0), 0);
    return [
      { name: `${users.toLocaleString('en-US')} users in ${c.guilds.cache.size} servers`, type: ActivityType.Watching },
      { name: '/help', type: ActivityType.Listening },
      { name: 'custom', state: '🌐 orderly-bot.pages.dev/dashboard', type: ActivityType.Custom },
    ];
  };
  let presenceIdx = 0;
  const rotate = () => {
    const list = presences();
    c.user.setPresence({ status: 'online', activities: [list[presenceIdx++ % list.length]] });
  };
  rotate();
  setInterval(rotate, 60 * 1000).unref();
  alerts.init(c);
  opsLog.init(c);
  opsLog.post('ok', '✅ Orderly is online', [`**Servers:** ${c.guilds.cache.size}`, `**Commands:** ${client.commands.size}`, `**Node:** ${process.version}`]);
  // keep the slash commands in sync with the code, so nothing is ever "missing" after an update
  registerCommands(c.user.id)
    .then(({ count, scope }) => console.log(`✅ Slash commands synced: ${count} (${scope})`))
    .catch((e) => console.error('❌ Could not register slash commands:', e.message));
  startSweeper(c);
});

client.on(Events.MessageCreate, (m) => onMessage(m).catch((e) => console.error('[message]', e)));
client.on(Events.InteractionCreate, (i) => onInteraction(i));

// keep the database tidy when channels disappear
client.on(Events.ChannelDelete, async (ch) => {
  try {
    await db.markChannelDeleted(ch.id);
    await db.deleteRoom(ch.id);
  } catch (e) {
    console.error('[channelDelete]', e.message);
  }
});

client.on(Events.GuildCreate, (g) => {
  opsLog.post('ok', '➕ Joined a server', [`**Name:** ${g.name}`, `**ID:** \`${g.id}\``, `**Members:** ${g.memberCount}`, `**Owner:** <@${g.ownerId}>`, `**Total servers:** ${client.guilds.cache.size}`]);
});

// when the bot leaves a server, remove that server's data (privacy)
client.on(Events.GuildDelete, async (guild) => {
  if (!guild.available) return; // temporary outage, not a real leave
  try {
    await db.deleteGuildData(guild.id);
    console.log(`🗑️ Removed data for guild ${guild.id}`);
    opsLog.post('warn', '➖ Left a server', [`**Name:** ${guild.name}`, `**ID:** \`${guild.id}\``, `**Total servers:** ${client.guilds.cache.size}`]);
  } catch (e) {
    console.error('[guildDelete]', e.message);
  }
});

process.on('unhandledRejection', (e) => { console.error('[unhandledRejection]', e); opsLog.error('unhandledRejection', e); });
process.on('uncaughtException', (e) => { console.error('[uncaughtException]', e); opsLog.error('uncaughtException', e); });

(async () => {
  try {
    await db.connect(); // fail fast if the MongoDB connection string is wrong
    await client.login(cfg.token);
  } catch (e) {
    console.error('❌ Startup failed:', e.message);
    process.exit(1);
  }
})();
