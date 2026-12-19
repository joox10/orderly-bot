// Orderly dashboard UI: plain JS, no build step. Every dynamic value goes through textContent / setAttribute (never innerHTML).
(function () {
  'use strict';

  // ---------- text (English / Arabic) ----------
  const D = {
    en: {
      title: 'Dashboard', signin: 'Sign in with Discord', signin_sub: 'Manage rooms, tickets and moderation for your servers.', signin_note: 'We only read your server list. Nothing is posted on your behalf.', logout: 'Sign out',
      servers: 'Your servers', servers_sub: 'Servers where you can manage the bot.', manage: 'Manage', add_bot: 'Add the bot', no_servers: 'No servers found. You need the Manage Server permission.',
      nav_overview: 'Overview', nav_rooms: 'Rooms', nav_tickets: 'Tickets', nav_access: 'Whitelist', nav_mod: 'Moderation', all_servers: 'All servers',
      plan: 'Plan', free: 'Free', premium: 'Premium', until: 'until', forever: 'no expiry', rooms: 'Rooms', open_tickets: 'Open tickets', total_tickets: 'Total tickets', rating: 'Average rating', none: '—',
      limits: 'Plan limits', lim_rooms: 'Rooms', lim_tickets: 'Open tickets per member', lim_tr: 'Transcript storage', days: 'days', unlimited: 'unlimited',
      lang_title: 'Server language', lang_sub: 'Language of the bot\'s messages in this server.', save: 'Save', saved: 'Saved. The bot applies it within a minute.',
      rooms_sub: 'Product rooms where posts are re-published with order buttons.', add_room: 'Add a room', edit: 'Edit', del: 'Delete', cancel: 'Cancel', enable: 'Enable', disable: 'Disable',
      room_channel: 'Room', room_category: 'Ticket category', room_mention: 'Mention', room_roles: 'Roles to mention (up to 3)', status: 'Status', enabled: 'Enabled', draft: 'Draft',
      m_none: 'No mention', m_everyone: '@everyone', m_here: '@here', m_role: 'Roles', no_rooms: 'No rooms yet.', room_note: 'New rooms start as drafts. Enable them when you are ready.',
      confirm_del: 'Delete this room? Existing tickets are kept.', choose: 'Choose…', room_saved: 'Room saved.', room_deleted: 'Room deleted.',
      t_settings: 'Ticket settings', t_limit: 'Open tickets per member', t_limit_h: 'The Free plan allows 1.', t_auto: 'Auto-close after (hours, 0 = off)', t_support: 'Support role', t_ratings: 'Ratings channel', t_logs: 'Default logs channel',
      t_form: 'Order form questions', t_form_h: 'One per line, up to 5 (45 characters each). Shown before an order ticket opens.', recent: 'Recent tickets', code: 'Code', type: 'Type', rating_s: 'Rating', reason: 'Close reason', created: 'Created',
      transcript: 'Transcript', no_tickets: 'No tickets yet.', open: 'open', closed: 'closed',
      wl_sub: 'Whitelisted members skip the product-room rules.', wl_bypass: 'Ignored (posts are left alone)', wl_mention: 'May ping roles and members', add_role: 'Add a role', add_user: 'Add a member by ID', add: 'Add', roles: 'Roles', members: 'Members', nobody: 'Nobody yet.', bad_id: 'Enter a valid member ID.',
      mod_sub: 'Warnings, banned words and the post cooldown.', w_max: 'Warnings before action', w_days: 'Warning expires after (days)', w_action: 'Action', a_timeout: 'Timeout', a_remove_role: 'Remove a role', a_none: 'Nothing',
      w_timeout: 'Timeout length (minutes)', w_role: 'Role to remove', w_roles: 'Roles allowed to warn', s_roles: 'Seller roles', s_roles_h: 'Only members with one of these roles can post in product rooms. Leave all unchecked to let anyone post. A room can also set its own roles with /setup-room.', cooldown: 'Post cooldown (seconds, 0 = off)', banned: 'Banned words', banned_h: 'One per line.', mod_settings: 'Moderation settings',
      loading: 'Loading…', error: 'Something went wrong.',
      'err.room_limit': 'You reached your plan\'s room limit.', 'err.form_limit': 'Your plan allows fewer order-form questions (Free: 2, Premium: 5).', 'err.bad_channel': 'Pick a valid room.', 'err.bad_category': 'Pick a valid category.', 'err.role_needed': 'Pick at least one role for a role mention.', 'err.role_extra': 'Roles can only be used with the role mention.', 'err.bad_roles': 'One of the roles is not valid.', 'err.other_guild': 'That room belongs to another server.', 'err.forbidden': 'You cannot manage this server.', 'err.bot_not_in_guild': 'The bot is not in this server.', 'err.rate_limited': 'Too many requests. Wait a moment.',
    },
    ar: {
      title: 'لوحة التحكم', signin: 'سجّل الدخول بديسكورد', signin_sub: 'تحكم في الرومات والتذاكر والإشراف لسيرفراتك.', signin_note: 'بنقرا قايمة سيرفراتك بس. مفيش حاجة بتتنشر باسمك.', logout: 'تسجيل الخروج',
      servers: 'سيرفراتك', servers_sub: 'السيرفرات اللي تقدر تتحكم فيها في البوت.', manage: 'إدارة', add_bot: 'ضيف البوت', no_servers: 'مفيش سيرفرات. لازم تكون عندك صلاحية Manage Server.',
      nav_overview: 'نظرة عامة', nav_rooms: 'الرومات', nav_tickets: 'التذاكر', nav_access: 'الوايت ليست', nav_mod: 'الإشراف', all_servers: 'كل السيرفرات',
      plan: 'الباقة', free: 'مجانية', premium: 'بريميوم', until: 'لحد', forever: 'بدون انتهاء', rooms: 'الرومات', open_tickets: 'تذاكر مفتوحة', total_tickets: 'كل التذاكر', rating: 'متوسط التقييم', none: '—',
      limits: 'حدود الباقة', lim_rooms: 'الرومات', lim_tickets: 'تذاكر مفتوحة لكل عضو', lim_tr: 'حفظ الترانسكربت', days: 'يوم', unlimited: 'بدون حد',
      lang_title: 'لغة السيرفر', lang_sub: 'لغة رسائل البوت في السيرفر ده.', save: 'حفظ', saved: 'اتحفظ. البوت بيطبّقه خلال دقيقة.',
      rooms_sub: 'رومات المنتجات اللي المنشورات بتتنشر فيها تاني مع أزرار الطلب.', add_room: 'إضافة روم', edit: 'تعديل', del: 'حذف', cancel: 'إلغاء', enable: 'تفعيل', disable: 'إيقاف',
      room_channel: 'الروم', room_category: 'كاتيجوري التذاكر', room_mention: 'المنشن', room_roles: 'الرتب اللي تتمنشن (لحد 3)', status: 'الحالة', enabled: 'مفعّل', draft: 'مسودة',
      m_none: 'بدون منشن', m_everyone: '@everyone', m_here: '@here', m_role: 'رتب', no_rooms: 'مفيش رومات لسه.', room_note: 'الرومات الجديدة بتبدأ كمسودة. فعّلها لما تكون جاهز.',
      confirm_del: 'تحذف الروم ده؟ التذاكر الموجودة هتفضل زي ما هي.', choose: 'اختار…', room_saved: 'الروم اتحفظ.', room_deleted: 'الروم اتحذف.',
      t_settings: 'إعدادات التذاكر', t_limit: 'تذاكر مفتوحة لكل عضو', t_limit_h: 'الباقة المجانية بتسمح بتذكرة واحدة.', t_auto: 'إغلاق تلقائي بعد (ساعات، 0 = مقفول)', t_support: 'رتبة الدعم', t_ratings: 'روم التقييمات', t_logs: 'روم اللوجز الافتراضي',
      t_form: 'أسئلة فورم الطلب', t_form_h: 'سؤال في كل سطر، لحد 5 (45 حرف لكل سؤال). بتظهر قبل ما تذكرة الطلب تتفتح.', recent: 'آخر التذاكر', code: 'الكود', type: 'النوع', rating_s: 'التقييم', reason: 'سبب الإغلاق', created: 'التاريخ',
      transcript: 'الترانسكربت', no_tickets: 'مفيش تذاكر لسه.', open: 'مفتوحة', closed: 'مقفولة',
      wl_sub: 'الأعضاء في الوايت ليست بيتخطوا قواعد رومات المنتجات.', wl_bypass: 'متجاهَلين (منشوراتهم بتتساب)', wl_mention: 'يقدروا يمنشنوا رتب وأعضاء', add_role: 'إضافة رتبة', add_user: 'إضافة عضو بالـ ID', add: 'إضافة', roles: 'الرتب', members: 'الأعضاء', nobody: 'مفيش حد لسه.', bad_id: 'اكتب ID عضو صحيح.',
      mod_sub: 'التحذيرات والكلمات الممنوعة وفاصل المنشورات.', w_max: 'عدد التحذيرات قبل الإجراء', w_days: 'التحذير بينتهي بعد (أيام)', w_action: 'الإجراء', a_timeout: 'تقييد مؤقت', a_remove_role: 'سحب رتبة', a_none: 'ولا حاجة',
      w_timeout: 'مدة التقييد (دقايق)', w_role: 'الرتبة اللي تتسحب', w_roles: 'رتب مسموح لها بالتحذير', s_roles: 'رتب البائعين', s_roles_h: 'اللي معاه واحدة من الرتب دي بس ينشر في رومات المنتجات. سيبهم كلهم من غير اختيار عشان أي حد ينشر. وكمان تقدر تحدد رتب لكل روم من /setup-room.', cooldown: 'فاصل بين المنشورات (ثواني، 0 = مقفول)', banned: 'الكلمات الممنوعة', banned_h: 'كلمة في كل سطر.', mod_settings: 'إعدادات الإشراف',
      loading: 'جاري التحميل…', error: 'حصلت مشكلة.',
      'err.room_limit': 'وصلت للحد الأقصى من الرومات في باقتك.', 'err.form_limit': 'باقتك بتسمح بأسئلة أقل في فورم الطلب (المجانية 2، بريميوم 5).', 'err.bad_channel': 'اختار روم صحيح.', 'err.bad_category': 'اختار كاتيجوري صحيحة.', 'err.role_needed': 'اختار رتبة واحدة على الأقل لمنشن الرتب.', 'err.role_extra': 'الرتب بتتستخدم مع منشن الرتب بس.', 'err.bad_roles': 'إحدى الرتب مش صحيحة.', 'err.other_guild': 'الروم ده تابع لسيرفر تاني.', 'err.forbidden': 'مش مسموح لك تتحكم في السيرفر ده.', 'err.bot_not_in_guild': 'البوت مش موجود في السيرفر ده.', 'err.rate_limited': 'طلبات كتير. استنى شوية.',
    },
  };
  let lang = 'en';
  try { const s = localStorage.getItem('orderly-dash-lang'); lang = s || ((navigator.language || '').toLowerCase().startsWith('ar') ? 'ar' : 'en'); } catch (e) { /* ignore */ }
  const t = (k) => D[lang][k] ?? D.en[k] ?? k;
  const setLang = (l) => { lang = l; try { localStorage.setItem('orderly-dash-lang', l); } catch (e) { /* ignore */ } document.documentElement.lang = l; document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr'; route(); };

  // ---------- tiny DOM helper ----------
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'value') e.value = v;
      else if (v === true) e.setAttribute(k, '');
      else e.setAttribute(k, v);
    }
    for (const c of kids.flat(Infinity)) { if (c == null || c === false) continue; e.append(c.nodeType ? c : document.createTextNode(String(c))); }
    return e;
  }
  const app = document.getElementById('app');

  function toast(msg, bad) {
    const box = document.getElementById('toast');
    const el = h('div', { class: bad ? 'err' : '' }, msg);
    box.replaceChildren(el);
    clearTimeout(toast.tm);
    toast.tm = setTimeout(() => el.remove(), 3500);
  }
  const errText = (e) => { const m = String(e.message || ''); return D[lang]['err.' + m] || D.en['err.' + m] || (m && !/^[a-z_]+$/.test(m) ? m : t('error') + (m ? ` (${m})` : '')); };

  // ---------- API ----------
  const state = { me: null, meta: {}, };
  async function api(method, path, body) {
    const r = await fetch('/api' + path, {
      method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'orderly-dashboard' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (r.status === 401) { state.me = null; throw new Error('unauthorized'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'error');
    return j;
  }
  const guarded = (fn) => async (...a) => { try { await fn(...a); } catch (e) { if (e.message !== 'unauthorized') toast(errText(e), true); else route(); } };
  async function metaFor(gid) { return (state.meta[gid] ??= await api('GET', `/guilds/${gid}/meta`)); }

  // ---------- shared pieces ----------
  const field = (label, control, hint) => h('label', { class: 'f' }, label, control, hint ? h('small', null, hint) : null);
  const opt = (value, text, selected) => h('option', { value, selected: selected ? true : false }, text);
  function select(options, value, props) { return h('select', props, options.map(([v, tx]) => opt(v, tx, v === value))); }
  const roleName = (meta, id) => meta.roles.find((r) => r.id === id)?.name ?? id;
  const chanName = (meta, id) => { const c = meta.channels.find((x) => x.id === id); return c ? '#' + c.name : id; };
  const catName = (meta, id) => meta.categories.find((x) => x.id === id)?.name ?? id;
  const fmtDate = (ms) => (ms ? new Date(ms).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB') : t('none'));
  const lines = (s) => s.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);

  // tiny inline icons (built with the DOM API, never innerHTML)
  const ICONS = {
    overview: ['M4 4h7v7H4z', 'M13 4h7v4h-7z', 'M13 10h7v10h-7z', 'M4 13h7v7H4z'],
    rooms: ['M5 9h14', 'M5 15h14', 'M10 4 8 20', 'M16 4l-2 16'],
    tickets: ['M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z', 'M14 6v2', 'M14 11v2', 'M14 16v2'],
    access: ['M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z', 'M9 12l2 2 4-4'],
    mod: ['M5 21V4', 'M5 4h12l-2 4 2 4H5'],
    back: ['M15 6l-6 6 6 6'],
  };
  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
    for (const d of ICONS[name]) { const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); svg.append(p); }
    return svg;
  }
  const themeBtn = () => {
    const ns = 'http://www.w3.org/2000/svg';
    const mk = (cls, ds, circle) => { const s = document.createElementNS(ns, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); if (circle) { const c = document.createElementNS(ns, 'circle'); c.setAttribute('cx', '12'); c.setAttribute('cy', '12'); c.setAttribute('r', '4'); s.append(c); } const p = document.createElementNS(ns, 'path'); p.setAttribute('d', ds); s.append(p); return s; };
    return h('button', { class: 'themebtn', type: 'button', 'data-theme-toggle': '', 'aria-label': 'Switch theme' },
      mk('i-moon', 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z'),
      mk('i-sun', 'M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4', true));
  };
  const langBtn = () => h('button', { class: 'ghost', type: 'button', onclick: () => setLang(lang === 'ar' ? 'en' : 'ar') }, lang === 'ar' ? 'EN' : 'عربي');
  const logoutBtn = () => h('button', { class: 'ghost', type: 'button', onclick: async () => { await fetch('/auth/logout', { method: 'POST', headers: { 'X-Requested-With': 'orderly-dashboard' } }); state.me = null; state.meta = {}; location.hash = '#/'; route(); } }, t('logout'));
  const brand = () => h('a', { class: 'brand', href: '#/' }, h('img', { src: 'assets/logo.png', alt: '', width: 30, height: 30 }), h('span', null, 'Orderly'));

  function chrome(content, guild, active) {
    const user = state.me.user;
    if (!guild) {
      return h('div', { class: 'app solo' }, h('div', null,
        h('div', { class: 'topbar' }, brand(), h('span', { class: 'sp' }), h('div', { class: 'who' }, h('b', null, user.name), themeBtn(), langBtn(), logoutBtn())),
        h('main', { class: 'main' }, content)));
    }
    const nav = [['overview', 'nav_overview'], ['rooms', 'nav_rooms'], ['tickets', 'nav_tickets'], ['access', 'nav_access'], ['mod', 'nav_mod']];
    const side = h('aside', { class: 'side' }, brand(),
      h('div', { class: 'guild' }, guildIcon(guild), h('span', null, guild.name)),
      h('nav', { class: 'nav' }, nav.map(([k, label]) => h('a', { href: `#/g/${guild.id}/${k}`, class: k === active ? 'on' : '', 'aria-current': k === active ? 'page' : null }, icon(k), h('span', null, t(label))))),
      h('div', { class: 'push' }),
      h('a', { class: 'back', href: '#/' }, icon('back'), h('span', null, t('all_servers'))),
      h('div', { class: 'who' }, h('b', null, user.name), themeBtn(), langBtn(), logoutBtn()));
    return h('div', { class: 'app' }, side, h('div', null,
      h('div', { class: 'mhead' }, h('span', null, guild.name), h('span', { class: 'sp' }), themeBtn(), langBtn()),
      h('main', { class: 'main' }, content)));
  }
  const head = (title, sub) => h('div', { class: 'page-head' }, h('h1', { class: 'pt' }, title), sub ? h('p', { class: 'sub' }, sub) : null);
  const stub = (value, label, pro) => h('div', { class: 'stub' + (pro ? ' pro' : '') }, h('div', { class: 'v' }, value), h('div', { class: 'perf' }), h('div', { class: 'l' }, label));
  function skeleton() {
    return [h('div', { class: 'sk h1' }), h('div', { class: 'sk p' }), h('div', { class: 'cards' }, [1, 2, 3, 4].map(() => h('div', { class: 'sk stub' }))), h('div', { class: 'sk panel' })];
  }
  function guildIcon(g) {
    return h('div', { class: 'av' }, g.icon ? h('img', { src: `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png?size=64`, alt: '' }) : (g.name || '?').slice(0, 1).toUpperCase());
  }
  const show = (nodes) => app.replaceChildren(...[].concat(nodes));

  // ---------- pages ----------
  function loginPage() {
    show(h('div', { class: 'gate' },
      h('div', { class: 'tools' }, themeBtn(), h('button', { class: 'btn small', type: 'button', onclick: () => setLang(lang === 'ar' ? 'en' : 'ar') }, lang === 'ar' ? 'EN' : 'عربي')),
      h('div', { class: 'ticket' },
        h('div', { class: 'top' }, h('img', { src: 'assets/logo.png', alt: 'Orderly' }), h('h1', null, 'Orderly'), h('p', null, t('signin_sub'))),
        h('div', { class: 'perf' }),
        h('div', { class: 'stub-body' }, h('a', { class: 'btn primary', href: '/auth/login' }, t('signin')), h('small', null, t('signin_note'))))));
  }

  function serversPage() {
    const { guilds, inviteUrl } = state.me;
    const cards = guilds.length ? guilds.map((g) => h('div', { class: 'gcard' }, guildIcon(g), h('div', { class: 'grow' }, h('div', { class: 'nm' }, g.name)),
      g.bot_in ? h('a', { class: 'btn small primary', href: `#/g/${g.id}/overview` }, t('manage'))
        : h('a', { class: 'btn small', href: `${inviteUrl}&guild_id=${g.id}&disable_guild_select=true`, target: '_blank', rel: 'noopener' }, t('add_bot'))))
      : h('p', { class: 'empty' }, t('no_servers'));
    show(chrome([head(t('servers'), t('servers_sub')), h('div', { class: 'guilds' }, cards)]));
  }

  async function overviewPage(g) {
    const [o] = await Promise.all([api('GET', `/guilds/${g.id}/overview`)]);
    const pro = o.plan.tier === 'premium';
    const lim = (v, unit) => (v == null ? t('unlimited') : unit ? `${v} ${unit}` : v);
    const langSel = select([['en', 'English'], ['ar', 'العربية']], o.language);
    show(chrome([
      head(t('nav_overview'), g.name),
      h('div', { class: 'cards' },
        stub(pro ? t('premium') : t('free'), t('plan') + (pro ? ` · ${o.plan.expires_at ? t('until') + ' ' + fmtDate(o.plan.expires_at) : t('forever')}` : ''), pro),
        stub(`${o.rooms.used}/${o.plan.rooms}`, t('rooms')),
        stub(o.stats.totals.open, t('open_tickets')),
        stub(o.stats.totals.total, t('total_tickets')),
        stub(o.stats.rating.avg == null ? t('none') : `${o.stats.rating.avg.toFixed(2)} ★`, t('rating'))),
      h('div', { class: 'panel' }, h('h2', null, t('limits')), h('div', { class: 'row' },
        h('div', null, h('div', { style: 'color:var(--mut)' }, t('lim_rooms')), h('b', null, lim(o.plan.rooms))),
        h('div', null, h('div', { style: 'color:var(--mut)' }, t('lim_tickets')), h('b', null, lim(o.plan.ticketCap))),
        h('div', null, h('div', { style: 'color:var(--mut)' }, t('lim_tr')), h('b', null, lim(o.plan.transcriptDays, t('days')))))),
      h('div', { class: 'panel' }, h('h2', null, t('lang_title')), h('p', { class: 'sub' }, t('lang_sub')), field('', langSel),
        h('div', { class: 'actions' }, h('button', { class: 'btn primary', type: 'button', onclick: guarded(async () => { await api('PUT', `/guilds/${g.id}/settings`, { language: langSel.value }); toast(t('saved')); }) }, t('save')))),
    ], g, 'overview'));
  }

  async function roomsPage(g, editing) {
    const [meta, rooms] = await Promise.all([metaFor(g.id), api('GET', `/guilds/${g.id}/rooms`)]);
    const mention = (r) => (r.mention_type === 'role' ? r.mention_role_ids.map((id) => '@' + roleName(meta, id)).join(', ') : t('m_' + r.mention_type));
    const rows = rooms.map((r) => h('tr', null,
      h('td', null, chanName(meta, r.channel_id)), h('td', null, catName(meta, r.category_id)), h('td', null, mention(r)),
      h('td', null, h('span', { class: 'pill' + (r.enabled ? ' on' : '') }, r.enabled ? t('enabled') : t('draft'))),
      h('td', null, h('div', { class: 'actions', style: 'margin:0' },
        h('button', { class: 'btn small ' + (r.enabled ? '' : 'ok'), type: 'button', onclick: guarded(async () => { await api('PATCH', `/guilds/${g.id}/rooms/${r.channel_id}`, { enabled: !r.enabled }); await roomsPage(g); }) }, r.enabled ? t('disable') : t('enable')),
        h('button', { class: 'btn small', type: 'button', onclick: () => roomsPage(g, r) }, t('edit')),
        h('button', { class: 'btn small danger', type: 'button', onclick: guarded(async () => { if (!confirm(t('confirm_del'))) return; await api('DELETE', `/guilds/${g.id}/rooms/${r.channel_id}`); toast(t('room_deleted')); await roomsPage(g); }) }, t('del'))))));

    const e = editing || {};
    const chan = select([['', t('choose')], ...meta.channels.map((c) => [c.id, '#' + c.name])], e.channel_id || '', { disabled: !!editing });
    const cat = select([['', t('choose')], ...meta.categories.map((c) => [c.id, c.name])], e.category_id || '');
    const men = select(['none', 'everyone', 'here', 'role'].map((m) => [m, t('m_' + m)]), e.mention_type || 'none');
    const picked = new Set(e.mention_role_ids || []);
    const roleBoxes = meta.roles.map((r) => h('label', null, h('input', { type: 'checkbox', value: r.id, checked: picked.has(r.id) }), r.name));
    const form = h('div', { class: 'panel' }, h('h2', null, editing ? t('edit') + ' ' + chanName(meta, e.channel_id) : t('add_room')), h('p', { class: 'sub' }, t('room_note')),
      h('div', { class: 'row' }, field(t('room_channel'), chan), field(t('room_category'), cat), field(t('room_mention'), men)),
      h('div', { style: 'margin-top:14px' }, field(t('room_roles'), h('div', { class: 'chk' }, roleBoxes))),
      h('div', { class: 'actions' },
        h('button', { class: 'btn primary', type: 'button', onclick: guarded(async () => {
          const body = { channel_id: chan.value, category_id: cat.value, mention_type: men.value, mention_role_ids: roleBoxes.map((l) => l.firstChild).filter((i) => i.checked).map((i) => i.value) };
          if (editing) await api('PATCH', `/guilds/${g.id}/rooms/${e.channel_id}`, body); else await api('POST', `/guilds/${g.id}/rooms`, body);
          toast(t('room_saved')); await roomsPage(g);
        }) }, t('save')),
        editing ? h('button', { class: 'btn', type: 'button', onclick: () => roomsPage(g) }, t('cancel')) : null));

    show(chrome([head(t('nav_rooms'), t('rooms_sub')),
      h('div', { class: 'panel' }, rows.length ? h('div', { class: 'tbl' }, h('table', null, h('thead', null, h('tr', null, [t('room_channel'), t('room_category'), t('room_mention'), t('status'), ''].map((x) => h('th', null, x)))), h('tbody', null, rows))) : h('p', { class: 'empty' }, t('no_rooms'))),
      form], g, 'rooms'));
  }

  async function ticketsPage(g) {
    const [meta, s, tickets] = await Promise.all([metaFor(g.id), api('GET', `/guilds/${g.id}/settings`), api('GET', `/guilds/${g.id}/tickets`)]);
    const limit = h('input', { type: 'number', min: 1, max: 10, value: s.ticket_limit });
    const auto = h('input', { type: 'number', min: 0, max: 720, value: s.auto_close_hours });
    const roleSel = (v) => select([['', t('none')], ...meta.roles.map((r) => [r.id, r.name])], v || '');
    const chanSel = (v) => select([['', t('none')], ...meta.channels.map((c) => [c.id, '#' + c.name])], v || '');
    const support = roleSel(s.support_role_id), ratings = chanSel(s.ratings_channel_id), logs = chanSel(s.logs_channel_id);
    const form = h('textarea', { rows: 5 }, (s.form_questions || []).join('\n'));
    const rows = tickets.map((x) => h('tr', null, h('td', null, x.code), h('td', null, x.type || t('none')),
      h('td', null, h('span', { class: 'pill' + (x.status === 'open' ? ' on' : '') }, x.status === 'open' ? t('open') : t('closed'))),
      h('td', null, x.rating == null ? t('none') : x.rating + ' ★'), h('td', null, x.close_reason || t('none')), h('td', null, fmtDate(x.created_at)),
      h('td', null, x.status === 'closed' ? h('a', { class: 'btn small', href: `/api/guilds/${g.id}/transcripts/${x.code}`, download: '' }, t('transcript')) : null)));
    show(chrome([head(t('nav_tickets')),
      h('div', { class: 'panel' }, h('h2', null, t('t_settings')),
        h('div', { class: 'row' }, field(t('t_limit'), limit, t('t_limit_h')), field(t('t_auto'), auto), field(t('t_support'), support), field(t('t_ratings'), ratings), field(t('t_logs'), logs)),
        h('div', { style: 'margin-top:14px' }, field(t('t_form'), form, t('t_form_h'))),
        h('div', { class: 'actions' }, h('button', { class: 'btn primary', type: 'button', onclick: guarded(async () => {
          await api('PUT', `/guilds/${g.id}/settings`, { ticket_limit: Number(limit.value), auto_close_hours: Number(auto.value), support_role_id: support.value || null, ratings_channel_id: ratings.value || null, logs_channel_id: logs.value || null, form_questions: lines(form.value) });
          toast(t('saved'));
        }) }, t('save')))),
      h('div', { class: 'panel' }, h('h2', null, t('recent')),
        rows.length ? h('div', { class: 'tbl' }, h('table', null, h('thead', null, h('tr', null, [t('code'), t('type'), t('status'), t('rating_s'), t('reason'), t('created'), ''].map((x) => h('th', null, x)))), h('tbody', null, rows))) : h('p', { class: 'empty' }, t('no_tickets'))),
    ], g, 'tickets'));
  }

  async function accessPage(g) {
    const [meta, wl] = await Promise.all([metaFor(g.id), api('GET', `/guilds/${g.id}/whitelist`)]);
    const section = (kind, title) => {
      const reload = () => accessPage(g);
      const tagFor = (type, id) => h('span', { class: 'tag' }, type === 'role' ? '@' + roleName(meta, id) : id,
        h('button', { type: 'button', 'aria-label': t('del'), onclick: guarded(async () => { await api('DELETE', `/guilds/${g.id}/whitelist`, { kind, target_type: type, target_id: id }); await reload(); }) }, '×'));
      const roleSel = select([['', t('choose')], ...meta.roles.map((r) => [r.id, r.name])], '');
      const userIn = h('input', { type: 'text', inputmode: 'numeric', placeholder: '123456789012345678' });
      const add = (type, id) => guarded(async () => { await api('POST', `/guilds/${g.id}/whitelist`, { kind, target_type: type, target_id: id() }); await reload(); });
      return h('div', { class: 'panel' }, h('h2', null, title),
        h('b', null, t('roles')), h('div', { class: 'tags', style: 'margin-top:8px' }, wl[kind].roles.length ? wl[kind].roles.map((id) => tagFor('role', id)) : h('span', { class: 'empty' }, t('nobody'))),
        h('div', { class: 'actions', style: 'margin:0 0 18px' }, roleSel, h('button', { class: 'btn', type: 'button', onclick: add('role', () => roleSel.value) }, t('add'))),
        h('b', null, t('members')), h('div', { class: 'tags', style: 'margin-top:8px' }, wl[kind].users.length ? wl[kind].users.map((id) => tagFor('user', id)) : h('span', { class: 'empty' }, t('nobody'))),
        h('div', { class: 'actions', style: 'margin:0' }, userIn, h('button', { class: 'btn', type: 'button', onclick: () => { if (!/^\d{15,22}$/.test(userIn.value.trim())) return toast(t('bad_id'), true); add('user', () => userIn.value.trim())(); } }, t('add'))));
    };
    show(chrome([head(t('nav_access'), t('wl_sub')), h('div', { class: 'twocol' }, section('bypass', t('wl_bypass')), section('mention', t('wl_mention')))], g, 'access'));
  }

  async function modPage(g) {
    const [meta, s] = await Promise.all([metaFor(g.id), api('GET', `/guilds/${g.id}/settings`)]);
    const num = (v, min, max) => h('input', { type: 'number', min, max, value: v });
    const max = num(s.warn_max, 1, 20), days = num(s.warn_days, 1, 365), tmo = num(s.warn_timeout_minutes, 1, 40320), cd = num(s.post_cooldown, 0, 3600);
    const action = select([['timeout', t('a_timeout')], ['remove_role', t('a_remove_role')], ['none', t('a_none')]], s.warn_action);
    const role = select([['', t('none')], ...meta.roles.map((r) => [r.id, r.name])], s.warn_remove_role_id || '');
    const picked = new Set(s.warn_roles || []);
    const boxes = meta.roles.map((r) => h('label', null, h('input', { type: 'checkbox', value: r.id, checked: picked.has(r.id) }), r.name));
    const sellerPicked = new Set(s.seller_roles || []);
    const sellerBoxes = meta.roles.map((r) => h('label', null, h('input', { type: 'checkbox', value: r.id, checked: sellerPicked.has(r.id) }), r.name));
    const words = h('textarea', { rows: 6 }, (s.banned_words || []).join('\n'));
    show(chrome([head(t('nav_mod'), t('mod_sub')),
      h('div', { class: 'panel' }, h('h2', null, t('mod_settings')),
        h('div', { class: 'row' }, field(t('w_max'), max), field(t('w_days'), days), field(t('w_action'), action), field(t('w_timeout'), tmo), field(t('w_role'), role), field(t('cooldown'), cd)),
        h('div', { style: 'margin-top:14px' }, field(t('w_roles'), h('div', { class: 'chk' }, boxes))),
        h('div', { style: 'margin-top:14px' }, field(t('s_roles'), h('div', { class: 'chk' }, sellerBoxes), t('s_roles_h'))),
        h('div', { style: 'margin-top:14px' }, field(t('banned'), words, t('banned_h'))),
        h('div', { class: 'actions' }, h('button', { class: 'btn primary', type: 'button', onclick: guarded(async () => {
          await api('PUT', `/guilds/${g.id}/settings`, {
            warn_max: Number(max.value), warn_days: Number(days.value), warn_action: action.value, warn_timeout_minutes: Number(tmo.value), warn_remove_role_id: role.value || null,
            warn_roles: boxes.map((l) => l.firstChild).filter((i) => i.checked).map((i) => i.value), seller_roles: sellerBoxes.map((l) => l.firstChild).filter((i) => i.checked).map((i) => i.value), post_cooldown: Number(cd.value), banned_words: lines(words.value),
          });
          toast(t('saved'));
        }) }, t('save'))))], g, 'mod'));
  }

  // ---------- router ----------
  let routeToken = 0;
  async function route() {
    const token = ++routeToken;
    document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = 'Orderly ' + t('title');
    try {
      if (!state.me) state.me = await api('GET', '/me');
    } catch (e) { return loginPage(); }
    if (token !== routeToken) return;
    const m = /^#\/g\/(\d+)\/(\w+)/.exec(location.hash);
    if (!m) return serversPage();
    const g = state.me.guilds.find((x) => x.id === m[1] && x.bot_in);
    if (!g) { location.hash = '#/'; return; }
    show(chrome(skeleton(), g, m[2]));
    window.scrollTo(0, 0);
    const pages = { overview: overviewPage, rooms: roomsPage, tickets: ticketsPage, access: accessPage, mod: modPage };
    try { await (pages[m[2]] || overviewPage)(g); }
    catch (e) { if (e.message === 'unauthorized') { state.me = null; return loginPage(); } toast(errText(e), true); }
  }
  window.addEventListener('hashchange', route);
  route();
})();
