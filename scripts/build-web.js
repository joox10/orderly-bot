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

fs.cpSync(path.join(root, 'site'), out, { recursive: true, filter: (src) => !src.endsWith('README.md') });
fs.cpSync(path.join(root, 'dashboard', 'public'), path.join(out, 'dashboard'), { recursive: true });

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
