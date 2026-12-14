// Renders the seller card as a PNG (SVG -> PNG with sharp). `sharp` is loaded lazily so the bot still
// runs (with a text fallback) if it is not installed.
const W = 920;
const THEMES = {
  default: { bg1: '#23253a', bg2: '#171826', accent: '#5865f2', text: '#ffffff', sub: '#9aa0b4', line: '#33364d', off: '#3a3d52', body: '#d7dae6' },
  midnight: { bg1: '#0b1020', bg2: '#05070f', accent: '#38bdf8', text: '#f1f5f9', sub: '#8a96b0', line: '#1e2a44', off: '#26324d', body: '#cbd5e1' },
  sunset: { bg1: '#3b1d2f', bg2: '#1f1020', accent: '#fb7185', text: '#fff7f5', sub: '#c9a5ad', line: '#52283f', off: '#4a2a40', body: '#f3d9dc' },
  emerald: { bg1: '#10302a', bg2: '#091a17', accent: '#34d399', text: '#f0fdf9', sub: '#8fb8ac', line: '#1d4a40', off: '#1f4a40', body: '#d1f0e6' },
  light: { bg1: '#ffffff', bg2: '#eef1f8', accent: '#4f46e5', text: '#111827', sub: '#6b7280', line: '#d5d9e6', off: '#d1d5db', body: '#374151' },
};
const THEME_NAMES = Object.keys(THEMES);
const H = 320;

let sharpMod;
function getSharp() {
  if (sharpMod === undefined) {
    try { sharpMod = require('sharp'); } catch { sharpMod = null; }
  }
  return sharpMod;
}

const esc = (s) => String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

const star = (cx, cy, r, fill) => {
  const pts = [];
  for (let k = 0; k < 10; k++) {
    const ang = -Math.PI / 2 + (k * Math.PI) / 5;
    const rad = k % 2 === 0 ? r : r * 0.45;
    pts.push(`${(cx + rad * Math.cos(ang)).toFixed(1)},${(cy + rad * Math.sin(ang)).toFixed(1)}`);
  }
  return `<polygon points="${pts.join(' ')}" fill="${fill}"/>`;
};

/**
 * @param {object} d
 * @param {string} d.name
 * @param {Buffer|null} d.avatar   PNG/JPEG/WEBP bytes (or null)
 * @param {{posts:number,sold:number,orders:number,completed:number,avg:number|null,n:number}} d.stats
 * @param {object} d.labels        { role, posts, sold, orders, completed, noRating, ratings }
 * @returns {Promise<Buffer|null>} PNG, or null when sharp is unavailable
 */
async function sellerCard({ name, avatar, stats, labels, theme = 'default', accent = null, verified = false }) {
  const th = { ...(THEMES[theme] ?? THEMES.default), ...(accent ? { accent } : {}) };
  const sharp = getSharp();
  if (!sharp) return null;

  let avatarUri = null;
  if (avatar) {
    try {
      const png = await sharp(avatar).resize(200, 200, { fit: 'cover' }).png().toBuffer();
      avatarUri = `data:image/png;base64,${png.toString('base64')}`;
    } catch { /* fall back to the placeholder circle */ }
  }

  const font = "font-family=\"DejaVu Sans, Noto Sans, Arial, sans-serif\"";
  const blocks = [
    [labels.posts, stats.posts], [labels.sold, stats.sold], [labels.orders, stats.orders], [labels.completed, stats.completed], [labels.reps, stats.reps ?? 0],
  ].map(([label, value], k) => {
    const x = 300 + k * 120;
    return `<text x="${x}" y="200" ${font} font-size="38" font-weight="700" fill="${th.text}">${esc(value)}</text>
<text x="${x}" y="228" ${font} font-size="16" fill="${th.sub}">${esc(clip(label, 14))}</text>`;
  }).join('\n');

  const filled = stats.avg != null ? Math.round(stats.avg) : 0;
  const stars = [0, 1, 2, 3, 4].map((k) => star(312 + k * 34, 268, 14, k < filled ? '#fbbf24' : th.off)).join('');
  const ratingText = stats.avg != null ? `${stats.avg.toFixed(1)}  (${stats.n} ${labels.ratings})` : labels.noRating;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${th.bg1}"/><stop offset="1" stop-color="${th.bg2}"/></linearGradient>
<clipPath id="av"><circle cx="150" cy="160" r="88"/></clipPath>
</defs>
<rect width="${W}" height="${H}" rx="28" fill="url(#bg)"/>
<rect x="0" y="0" width="12" height="${H}" rx="6" fill="${th.accent}"/>
<circle cx="150" cy="160" r="96" fill="${th.accent}"/>
${avatarUri
    ? `<image href="${avatarUri}" x="62" y="72" width="176" height="176" clip-path="url(#av)" preserveAspectRatio="xMidYMid slice"/>`
    : `<circle cx="150" cy="160" r="88" fill="${th.off}"/><text x="150" y="182" ${font} font-size="64" font-weight="700" fill="${th.text}" text-anchor="middle">${esc([...name][0] ?? '?')}</text>`}
<text x="300" y="82" ${font} font-size="15" font-weight="700" letter-spacing="${/[\u0600-\u06FF]/.test(labels.role) ? 0 : 3}" fill="${th.accent}">${esc(labels.role.toUpperCase())}</text>
${verified ? `<g transform="translate(${300 + 20 + labels.role.length * 12} 66)"><rect width="92" height="22" rx="11" fill="${th.accent}"/><path d="M10 11.5l3 3 5.5-6" stroke="${th.bg2}" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><text x="25" y="16" ${font} font-size="12" font-weight="700" fill="${th.bg2}">VERIFIED</text></g>` : ''}
<text x="300" y="132" ${font} font-size="42" font-weight="700" fill="${th.text}">${esc(clip(name, 24))}</text>
<line x1="300" y1="156" x2="${W - 40}" y2="156" stroke="${th.line}" stroke-width="2"/>
${blocks}
${stars}
<text x="${312 + 5 * 34 + 10}" y="274" ${font} font-size="18" fill="${th.body}">${esc(ratingText)}</text>
</svg>`;

  return sharp(Buffer.from(svg)).png().toBuffer();
}

module.exports = { sellerCard, THEMES, THEME_NAMES };
