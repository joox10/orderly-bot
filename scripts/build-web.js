// Builds the Cloudflare Pages output folder `web/`:
//   /            -> site/              (marketing pages)
//   /dashboard/  -> dashboard/public/  (control panel UI)
//   /api/*, /auth/* are served by functions/ (see dashboard/worker.mjs)
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'web');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

fs.cpSync(path.join(root, 'site'), out, { recursive: true, filter: (src) => !src.endsWith('README.md') && !src.includes(`${path.sep}partials`) });
fs.cpSync(path.join(root, 'dashboard', 'public'), path.join(out, 'dashboard'), { recursive: true });
fs.copyFileSync(path.join(root, 'site', 'theme.js'), path.join(out, 'dashboard', 'theme.js')); // one theme switch for both

// ---- shared header/footer and the command reference (generated from the real command definitions) ----
const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const GROUPS = [
  ['g.start', 'Getting started', ['help', 'ping', 'language', 'premium']],
  ['g.sales', 'Sales and rooms', ['setup-room', 'rooms', 'room-preview', 'remove-room', 'set-line', 'seller', 'seller-roles', 'rep', 'set-rep', 'stats', 'post-cooldown', 'whitelist', 'banned-words']],
  ['g.tickets', 'Tickets', ['set-support', 'set-form', 'set-payments', 'ticket-limit', 'auto-close', 'welcome-image', 'transcript', 'note', 'priority', 'reply', 'ticket-sla', 'coupon', 'set-logs', 'set-ratings', 'message']],
  ['g.mod', 'Moderation', ['warn', 'warn-roles', 'warn-settings', 'blacklist']],
  ['g.brand', 'Premium tools', ['set-color', 'set-card-theme', 'verify', 'analytics', 'set-leaderboard', 'audit']],
];
const HIDDEN = new Set(['global-blacklist']); // bot-owner tools are not advertised
const OVERRIDE = { premium: { description: "Show this server's plan and limits", subs: [] } };
const cmds = fs.readdirSync(path.join(root, 'src', 'commands')).filter((f) => f.endsWith('.js'))
  .map((f) => require(path.join(root, 'src', 'commands', f)).data.toJSON()).filter((c) => !HIDDEN.has(c.name));
const byName = new Map(cmds.map((c) => [c.name, c]));
const used = new Set();
const row = (c) => {
  const o = OVERRIDE[c.name] ?? {};
  const pro = /^Premium:/i.test(c.description);
  const desc = (o.description ?? c.description).replace(/^Premium:\s*/i, '').replace(/^Bot owner only:\s*/i, '');
  const subs = (o.subs ?? (c.options ?? []).filter((x) => x.type === 1).map((x) => x.name)).join(' · ');
  const tags = (pro ? '<span class="tagp pro" data-i18n="cmd.t.pro">Premium</span>' : '') + (c.default_member_permissions && !pro ? '<span class="tagp" data-i18n="cmd.t.admin">Admin</span>' : '');
  return `    <div class="cmd-row"><code>/${esc(c.name)}</code><span class="d">${esc(desc)}${subs ? ` <em>(${esc(subs)})</em>` : ''}</span><span>${tags}</span></div>`;
};
let groups = '';
const section = (key, title, names) => {
  const rows = names.filter((n) => byName.has(n)).map((n) => { used.add(n); return row(byName.get(n)); });
  if (rows.length) groups += `  <section class="cmd-group"><h2 data-i18n="${key}">${esc(title)}</h2>\n${rows.join('\n')}\n  </section>\n`;
};
for (const [k, t, names] of GROUPS) section(k, t, names);
section('g.more', 'More', cmds.map((c) => c.name).filter((n) => !used.has(n)).sort());

const header = fs.readFileSync(path.join(root, 'site', 'partials', 'header.html'), 'utf8');
const footer = fs.readFileSync(path.join(root, 'site', 'partials', 'footer.html'), 'utf8');
for (const f of fs.readdirSync(out).filter((n) => n.endsWith('.html'))) {
  const file = path.join(out, f);
  const html = fs.readFileSync(file, 'utf8').replace('<!--#header-->', () => header).replace('<!--#footer-->', () => footer).replace('<!--#commands-->', () => groups);
  fs.writeFileSync(file, html);
}

// The dashboard may only load its own files and Discord avatars; the marketing site has no such rule.
fs.writeFileSync(path.join(out, '_headers'), `/dashboard/*
  Content-Security-Policy: default-src 'self'; img-src 'self' https://cdn.discordapp.com data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: same-origin
  X-Robots-Tag: noindex
/*
  X-Content-Type-Options: nosniff
`);

// Run functions only for the API and login paths; everything else is a plain static file.
fs.writeFileSync(path.join(out, '_routes.json'), JSON.stringify({ version: 1, include: ['/api/*', '/auth/*'], exclude: [] }, null, 2));

console.log('web/ built:', fs.readdirSync(out).join(', '));
