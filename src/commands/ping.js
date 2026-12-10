const { SlashCommandBuilder, InteractionContextType } = require('discord.js');
const ui = require('../utils/ui');
const i18n = require('../i18n');

const fmtUptime = (s) => {
  const d = Math.floor(s / 86400); const h = Math.floor((s % 86400) / 3600); const m = Math.floor((s % 3600) / 60);
  return [d && `${d}d`, (d || h) && `${h}h`, `${m}m`].filter(Boolean).join(' ');
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Check that the bot is online and how fast it responds')
    .setContexts(InteractionContextType.Guild),

  async execute(i) {
    const latency = Math.max(0, Date.now() - i.createdTimestamp);
    await i.deferReply(); // ack within 3s even on a cold cache (fixes Unknown interaction 10062)
    const t = await i18n.forGuild(i.guild.id);
    const ws = i.client.ws.ping;
    return ui.sayPublic(i, ui.COLORS.ok, t('ping.title'),
      [
        t('ping.latency', { ms: latency }),
        t('ping.ws', { ms: ws >= 0 ? Math.round(ws) : '—' }),
        t('ping.uptime', { time: fmtUptime(process.uptime()) }),
        t('ping.servers', { n: i.client.guilds.cache.size }),
      ].join('\n'));
  },
};
