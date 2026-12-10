// Registers (bulk-overwrites) the slash commands. Used automatically on every start and by `npm run deploy`.
const fs = require('fs');
const path = require('path');
const { REST, Routes } = require('discord.js');
const cfg = require('./config');

function buildBody() {
  const dir = path.join(__dirname, 'commands');
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.js'))
    .map((f) => require(path.join(dir, f)).data.toJSON());
}

async function registerCommands(clientId = cfg.clientId) {
  const body = buildBody();
  const rest = new REST().setToken(cfg.token);
  const route = cfg.devGuildId
    ? Routes.applicationGuildCommands(clientId, cfg.devGuildId)
    : Routes.applicationCommands(clientId);
  await rest.put(route, { body });
  return { count: body.length, scope: cfg.devGuildId ? `guild ${cfg.devGuildId}` : 'global' };
}

module.exports = { registerCommands, buildBody };
