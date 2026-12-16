// Verifies that every translation key used in src/ exists in BOTH locales, and that en/ar have the same keys.
//   node scripts/check-i18n.js
const fs = require('fs');
const path = require('path');

const en = require('../src/locales/en');
const ar = require('../src/locales/ar');
const root = path.join(__dirname, '..', 'src');

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? (d.name === 'locales' ? [] : walk(path.join(dir, d.name))) : d.name.endsWith('.js') ? [path.join(dir, d.name)] : []);
}

const used = new Map(); // key or prefix -> file
const dynamic = new Map();
// t('key'  /  tr(lang, 'key'  /  forGuild(...))('key'
const re = /(?:\bt\(|\btr\([^,()]+,|\)\()\s*(['"`])([a-z][\w.]*(?:\$\{[^}]*\}[\w.]*)*)\1/g;
for (const file of walk(root)) {
  const src = fs.readFileSync(file, 'utf8').replace(/^\s*\/\/.*$/gm, ''); // ignore comment lines
  for (const m of src.matchAll(re)) {
    const key = m[2];
    if (key.includes('${')) dynamic.set(key.split('${')[0], path.relative(root, file));
    else used.set(key, path.relative(root, file));
  }
}

let bad = 0;
const fail = (msg) => { bad += 1; console.error('✗', msg); };
for (const [k, f] of used) {
  if (!(k in en)) fail(`missing in en: ${k}  (${f})`);
  if (!(k in ar)) fail(`missing in ar: ${k}  (${f})`);
}
for (const [p, f] of dynamic) {
  if (!Object.keys(en).some((k) => k.startsWith(p))) fail(`no en keys with prefix "${p}"  (${f})`);
  if (!Object.keys(ar).some((k) => k.startsWith(p))) fail(`no ar keys with prefix "${p}"  (${f})`);
}
for (const k of Object.keys(en)) if (!(k in ar)) fail(`in en but not ar: ${k}`);
for (const k of Object.keys(ar)) if (!(k in en)) fail(`in ar but not en: ${k}`);
// {placeholders} must match between languages
const ph = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
for (const k of Object.keys(en)) if (k in ar && ph(en[k]) !== ph(ar[k])) fail(`placeholder mismatch: ${k}  en{${ph(en[k])}} ar{${ph(ar[k])}}`);

// every slash-command description needs its Arabic text (src/locales/command-descriptions.js)
{
  const AR = require('../src/locales/command-descriptions');
  const seen = new Set();
  const walk = (o) => { seen.add(o.description); (o.options ?? []).forEach(walk); };
  const fs2 = require('fs');
  for (const f of fs2.readdirSync(require('path').join(__dirname, '../src/commands')).filter((x) => x.endsWith('.js'))) {
    walk(require('../src/commands/' + f).data.toJSON());
  }
  for (const d of seen) {
    if (!AR[d]) fail(`no Arabic command description for: ${d}`);
    else if (AR[d].length > 100) fail(`Arabic description over 100 chars: ${d}`);
  }
}

console.log(`${Object.keys(en).length} en keys, ${Object.keys(ar).length} ar keys, ${used.size} static + ${dynamic.size} dynamic usages`);
if (bad) { console.error(`${bad} problem(s)`); process.exit(1); }
console.log('✓ i18n OK');
