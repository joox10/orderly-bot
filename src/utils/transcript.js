const i18n = require('../i18n');

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function fetchAll(channel, max = 2000) {
  const out = [];
  let before;
  while (out.length < max) {
    const batch = await channel.messages.fetch({ limit: 100, before });
    if (!batch.size) break;
    out.push(...batch.values());
    before = batch.last().id; // newest-first, so last() is the oldest
  }
  return out.reverse();
}

/** Builds a simple standalone HTML transcript. Returns { buffer, name, count }. */
async function buildTranscript(channel, ticket, lang = i18n.DEFAULT_LANG) {
  const t = i18n.forLang(lang);
  const messages = await fetchAll(channel);
  const rows = [];

  for (const m of messages) {
    const attachments = [...m.attachments.values()];
    // skip pure component messages (ticket panel / notices) that have no readable text
    if (m.author.bot && !m.content && !attachments.length) continue;

    const when = new Date(m.createdTimestamp).toISOString().replace('T', ' ').slice(0, 19);
    const files = attachments
      .map((a) => `<div class="att">📎 <a href="${esc(a.url)}">${esc(a.name)}</a></div>`)
      .join('');
    rows.push(`
      <div class="msg">
        <img src="${esc(m.author.displayAvatarURL({ extension: 'png', size: 64 }))}" alt="">
        <div>
          <div class="head"><b>${esc(m.member?.displayName ?? m.author.username)}</b> <span>${when} UTC</span></div>
          <div class="body">${esc(m.content)}</div>
          ${files}
        </div>
      </div>`);
  }

  const html = `<!doctype html>
<html lang="${t.lang}" dir="${i18n.dir(t.lang)}"><head><meta charset="utf-8">
<title>Transcript #${ticket.id}</title>
<style>
  body{font-family:system-ui,Segoe UI,Tahoma,sans-serif;background:#313338;color:#dbdee1;margin:0;padding:24px}
  h1{font-size:20px;margin:0 0 4px} .meta{color:#949ba4;margin-bottom:20px;font-size:13px}
  .msg{display:flex;gap:12px;margin:14px 0} .msg img{width:40px;height:40px;border-radius:50%}
  .head span{color:#949ba4;font-size:12px;margin-inline-start:6px}
  .body{white-space:pre-wrap;word-break:break-word} a{color:#00a8fc}
</style></head><body>
<h1>${esc(t('transcript.title', { id: ticket.id }))}</h1>
<div class="meta">${esc(t('transcript.meta', { channel: channel.name, count: messages.length }))}</div>
${rows.join('\n')}
</body></html>`;

  return { buffer: Buffer.from(html, 'utf8'), name: `transcript-${ticket.id}.html`, count: messages.length };
}

module.exports = { buildTranscript };
