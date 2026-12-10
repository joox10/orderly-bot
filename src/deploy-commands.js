// Manual registration:  npm run deploy   (the bot also does this automatically on every start)
const cfg = require('./config');
const { registerCommands } = require('./registerCommands');

if (!cfg.token || !cfg.clientId) {
  console.error('DISCORD_TOKEN and CLIENT_ID are required in .env');
  process.exit(1);
}

registerCommands()
  .then(({ count, scope }) => console.log(`✅ Registered ${count} commands (${scope})`))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
