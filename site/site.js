// ---- Edit these three values only ----
const ORDERLY = {
  clientId: '1577316193981694073',                        // Discord Application ID (Developer Portal > General Information). Empty = invite buttons open the support server.
  permissions: '1100317453328',        // same permission set as src/config.js
  support: 'https://discord.gg/pWtsJxC4qH',
};

(function () {
  // ---------- invite links ----------
  var invite = ORDERLY.clientId
    ? 'https://discord.com/oauth2/authorize?client_id=' + ORDERLY.clientId + '&permissions=' + ORDERLY.permissions + '&scope=bot%20applications.commands'
    : ORDERLY.support;
  document.querySelectorAll('[data-invite]').forEach(function (a) { a.href = invite; });

  // ---------- language (English default, Arabic with RTL) ----------
  var D = {
    en: {
      'nav.dash': 'Dashboard', 'nav.features': 'Features', 'nav.pricing': 'Pricing', 'nav.faq': 'FAQ', 'nav.support': 'Support',
      'hero.lead': 'Turn your Discord product rooms into a clean sales flow: organized posts, private order tickets and automatic ratings.',
      'cta.add': 'Add to Discord', 'cta.support': 'Support server',
      'chip.orders': '🛒 Orders', 'chip.tickets': '🎫 Tickets', 'chip.ratings': '⭐ Ratings',
      'how.title': 'How it works', 'how.sub': 'Four steps from a post to a rated sale.',
      's1.t': 'Member posts', 's1.p': 'A seller posts in a product room. The bot removes it and republishes it cleanly.',
      's2.t': 'Bot republishes', 's2.p': 'Same name and avatar, your mention, and Order Now / Support / Warn / Sold buttons.',
      's3.t': 'Buyer orders', 's3.p': 'Order Now opens a private ticket with the seller and your support role.',
      's4.t': 'Close and rate', 's4.p': 'Close with a reason, keep a searchable transcript, and let the buyer rate.',
      'feat.title': 'Everything a sales server needs', 'feat.sub': 'Built for Discord shops, marketplaces and service communities.',
      'f1.t': 'Product rooms', 'f1.p': 'Posts are re-published through a webhook with the seller\'s name, your chosen mention and an optional separator image.',
      'f2.t': 'Private order tickets', 'f2.p': 'Claim, add or remove members, rename, transfer to another category and close with a reason.',
      'f3.t': 'Searchable transcripts', 'f3.p': 'Every closed ticket is saved under a code like TR-XXXX-XXXX that you can look up anytime.',
      'f4.t': 'Service and seller ratings', 'f4.p': 'Customers rate the service and the seller when a ticket closes.',
      'f5.t': 'Seller cards', 'f5.p': '/seller renders a card with posts, sold items, orders, stars and reps. Members vouch with /rep.',
      'f6.t': 'Warnings and reports', 'f6.p': 'Warnings with automatic actions, member reports, whitelist, banned words and post cooldown.',
      'f7.t': 'Order forms', 'f7.p': 'Ask your questions in a pop-up before the ticket opens.',
      'f8.t': 'English and Arabic', 'f8.p': 'Every server picks its language, and every message can be customized.',
      'price.title': 'Free and Premium', 'price.sub': 'The core bot is free. Premium raises the limits and adds control for bigger shops.',
      'free.name': 'Free', 'free.tag': 'Everything to run a sales server.',
      'free.1': '3 product rooms', 'free.2': '1 open ticket per member', 'free.3': 'Transcripts kept for 30 days',
      'free.4': 'Warnings, reports, whitelist, ratings', 'free.5': 'English and Arabic', 'free.6': 'Order form with 2 questions',
      'pro.name': 'Premium', 'pro.tag': 'More room to grow, more control.',
      'pro.1': '30 product rooms', 'pro.2': 'Up to 10 open tickets per member', 'pro.3': 'Unlimited transcript storage',
      'pro.4': 'Order form with up to 5 questions and a payment-method menu (Free: 2 questions)',
      'pro.5': 'Your own accent color on ticket panels, seller cards and stats',
      'pro.6': 'Analytics report and a seller leaderboard that keeps itself up to date',
      'pro.7': 'Smart banned-word filter that catches disguised spellings like n1tr0 or b0t',
      'pro.8': 'Saved replies for tickets and reminders when a ticket stays unclaimed',
      'pro.9': 'Audit log: who changed which setting, kept for a year',
      'pro.10': 'Web dashboard to manage rooms, settings and tickets',
      'pro.11': 'Later: per-room welcome image and seller commissions',
      'pro.12': 'Seller card themes and a Verified badge for trusted sellers',
      'pro.13': 'Discount coupons that customers apply inside their ticket',
      'pro.14': 'Ticket priority: mark tickets normal, high or urgent',
      'badge.soon': 'Soon', 'badge.live': 'Live',
      'pro.cta': 'Get Premium', 'pro.note': 'Open a ticket in the support server to get started.',
      'cmd.title': 'Commands', 'cmd.sub': 'Type /help in your server to see them all with descriptions.',
      'faq.title': 'Questions',
      'q1': 'Which permissions does the bot need?', 'a1': 'View Channels, Send and Manage Messages, Embed Links, Attach Files, Manage Channels, Manage Roles, Manage Webhooks and Moderate Members. They are used to create ticket channels, republish posts and apply warnings.',
      'q2': 'Is it really free?', 'a2': 'Yes. The core features are free with limits (3 rooms, 1 open ticket per member, 2 form questions, 30-day transcripts). Premium raises them.',
      'q3': 'What data do you store?', 'a3': 'Only what the bot needs: server settings, rooms, posts, tickets, warnings and transcripts. See the Privacy Policy for details.',
      'q4': 'How do I get Premium?', 'a4': 'Open a ticket in the support server and we will set it up for you. Premium is per server.',
      'nav.commands': 'Commands', 'nav.premium': 'Premium',
      'teaser.title': 'Premium for bigger shops', 'teaser.sub': '30 rooms, more tickets per member, analytics, a seller leaderboard, coupons, themes and more.', 'teaser.cta': 'See Premium',
      'faq.sub': 'The short answers.',
      'band.title': 'Run your next sale on Orderly', 'band.sub': 'Add the bot in a minute, then manage everything from Discord or the dashboard.',
      'cmd.search': 'Search commands', 'cmd.none': 'No command matches your search.', 'cmd.t.pro': 'Premium', 'cmd.t.admin': 'Admin',
      'g.start': 'Getting started', 'g.sales': 'Sales and rooms', 'g.tickets': 'Tickets', 'g.mod': 'Moderation', 'g.brand': 'Premium tools', 'g.more': 'More',
      'foot.tag': 'Product rooms, order tickets and ratings for Discord shops.', 'foot.product': 'Product', 'foot.help': 'Help',
      'foot.terms': 'Terms of Service', 'foot.privacy': 'Privacy Policy', 'foot.dev': 'Developer: joox.10 · © 2026'
    },
    ar: {
      'nav.dash': 'لوحة التحكم', 'nav.features': 'المميزات', 'nav.pricing': 'الباقات', 'nav.faq': 'أسئلة', 'nav.support': 'الدعم',
      'hero.lead': 'حوّل رومات المنتجات في ديسكورد لتجربة بيع منظمة: منشورات مرتبة، تذاكر طلب خاصة وتقييم تلقائي.',
      'cta.add': 'ضيف البوت', 'cta.support': 'سيرفر الدعم',
      'chip.orders': '🛒 طلبات', 'chip.tickets': '🎫 تذاكر', 'chip.ratings': '⭐ تقييم',
      'how.title': 'بيشتغل إزاي', 'how.sub': 'أربع خطوات من المنشور لحد البيعة المقيّمة.',
      's1.t': 'العضو بينشر', 's1.p': 'البائع بينشر في روم المنتجات، والبوت بيمسح المنشور ويعيد نشره بشكل مرتب.',
      's2.t': 'البوت بينشر', 's2.p': 'بنفس الاسم والصورة، مع المنشن اللي إنت حددته وأزرار اطلب / الدعم / تحذير / تم البيع.',
      's3.t': 'المشتري بيطلب', 's3.p': 'زرار اطلب بيفتح تذكرة خاصة مع البائع ورتبة الدعم.',
      's4.t': 'إغلاق وتقييم', 's4.p': 'اقفل التذكرة بسبب، واحتفظ بترانسكربت قابل للبحث، والمشتري يقيّم.',
      'feat.title': 'كل اللي سيرفر البيع محتاجه', 'feat.sub': 'متصمم لمتاجر ديسكورد والأسواق ومجتمعات الخدمات.',
      'f1.t': 'رومات المنتجات', 'f1.p': 'المنشورات بتتنشر تاني عن طريق ويب هوك باسم البائع، مع المنشن اللي تختاره وصورة فاصلة اختيارية.',
      'f2.t': 'تذاكر طلب خاصة', 'f2.p': 'استلم، ضيف أو شيل أعضاء، غيّر الاسم، انقل لكاتيجوري تانية، واقفل بسبب.',
      'f3.t': 'ترانسكربت قابل للبحث', 'f3.p': 'كل تذكرة مقفولة بتتحفظ بكود زي <span dir="ltr">TR-XXXX-XXXX</span> تقدر تدور بيه في أي وقت.',
      'f4.t': 'تقييم الخدمة والبائع', 'f4.p': 'العميل بيقيّم الخدمة والبائع لما التذكرة تتقفل.',
      'f5.t': 'كارت البائع', 'f5.p': 'أمر <span dir="ltr">/seller</span> بيعمل كارت فيه المنشورات والمبيعات والطلبات والنجوم.',
      'f6.t': 'التحذيرات والبلاغات', 'f6.p': 'تحذيرات بإجراءات تلقائية، بلاغات الأعضاء، وايت ليست، كلمات ممنوعة وفاصل بين المنشورات.',
      'f7.t': 'فورم الطلب', 'f7.p': 'اسأل أسئلتك في نافذة قبل ما التذكرة تتفتح.',
      'f8.t': 'عربي وإنجليزي', 'f8.p': 'كل سيرفر يختار لغته، وكل رسالة تقدر تتعدل.',
      'price.title': 'مجاني وبريميوم', 'price.sub': 'البوت الأساسي مجاني. البريميوم بيرفع الحدود وبيدي تحكم أكتر للمتاجر الكبيرة.',
      'free.name': 'مجاني', 'free.tag': 'كل اللي تحتاجه لتشغيل سيرفر بيع.',
      'free.1': '3 رومات منتجات', 'free.2': 'تذكرة مفتوحة واحدة لكل عضو', 'free.3': 'الترانسكربت بيتحفظ 30 يوم',
      'free.4': 'تحذيرات وبلاغات ووايت ليست وتقييم', 'free.5': 'عربي وإنجليزي', 'free.6': 'فورم طلب بسؤالين',
      'pro.name': 'بريميوم', 'pro.tag': 'مساحة أكبر للنمو وتحكم أكتر.',
      'pro.1': '30 روم منتجات', 'pro.2': 'لحد 10 تذاكر مفتوحة لكل عضو', 'pro.3': 'تخزين ترانسكربت بدون حد',
      'pro.4': 'فورم طلب لحد 5 أسئلة مع قائمة اختيار طريقة الدفع (المجاني: سؤالين)',
      'pro.5': 'لون مخصص لبانلات التذاكر وكروت البائعين والإحصائيات',
      'pro.6': 'تقرير إحصائيات وليدربورد للبائعين بيتحدّث لوحده',
      'pro.7': 'فلتر كلمات ممنوعة ذكي بيمسك الكتابة المموّهة زي <span dir="ltr">n1tr0</span> أو <span dir="ltr">7ـساب</span>',
      'pro.8': 'ردود جاهزة للتذاكر وتذكير لما تذكرة تفضل من غير استلام',
      'pro.9': 'سجل تدقيق: مين غيّر أنهي إعداد، بيتحفظ سنة',
      'pro.10': 'لوحة تحكم على الويب لإدارة الرومات والإعدادات والتذاكر',
      'pro.11': 'لاحقًا: صورة ترحيب لكل روم وعمولات للبائعين',
      'pro.12': 'أشكال لكارت البائع وشارة موثّق للبائعين الموثوقين',
      'pro.13': 'كوبونات خصم العميل بيطبقها جوه التذكرة',
      'pro.14': 'أولوية التذاكر: عادية أو عالية أو عاجلة',
      'badge.soon': 'قريبًا', 'badge.live': 'متاح',
      'pro.cta': 'احصل على البريميوم', 'pro.note': 'افتح تذكرة في سيرفر الدعم عشان نبدأ.',
      'cmd.title': 'الأوامر', 'cmd.sub': 'اكتب <span dir="ltr">/help</span> في سيرفرك عشان تشوفهم كلهم مع الشرح.',
      'faq.title': 'أسئلة',
      'q1': 'البوت محتاج أنهي صلاحيات؟', 'a1': 'عرض الرومات، إرسال وإدارة الرسائل، تضمين الروابط، إرفاق الملفات، إدارة الرومات والرتب والويب هوك، وتقييد الأعضاء. بتتستخدم لإنشاء رومات التذاكر وإعادة نشر المنشورات وتطبيق التحذيرات.',
      'q2': 'هو مجاني فعلًا؟', 'a2': 'أيوه. المميزات الأساسية مجانية بحدود (3 رومات، تذكرة مفتوحة واحدة لكل عضو، سؤالين في الفورم، ترانسكربت 30 يوم). والبريميوم بيرفعها.',
      'q3': 'بتخزنوا إيه من البيانات؟', 'a3': 'اللي البوت محتاجه بس: إعدادات السيرفر والرومات والمنشورات والتذاكر والتحذيرات والترانسكربت. التفاصيل في سياسة الخصوصية.',
      'q4': 'أجيب البريميوم إزاي؟', 'a4': 'افتح تذكرة في سيرفر الدعم وهنفعّله لك. البريميوم لكل سيرفر.',
      'nav.commands': 'الأوامر', 'nav.premium': 'بريميوم',
      'teaser.title': 'بريميوم للمتاجر الكبيرة', 'teaser.sub': '30 روم، تذاكر أكتر لكل عضو، تحليلات، ترتيب البائعين، كوبونات، أشكال وأكتر.', 'teaser.cta': 'شوف بريميوم',
      'faq.sub': 'إجابات مختصرة.',
      'band.title': 'ابدأ بيعك الجاي مع Orderly', 'band.sub': 'ضيف البوت في دقيقة، وبعدها تحكم في كل حاجة من ديسكورد أو لوحة التحكم.',
      'cmd.search': 'ابحث في الأوامر', 'cmd.none': 'مفيش أمر مطابق لبحثك.', 'cmd.t.pro': 'بريميوم', 'cmd.t.admin': 'للإدارة',
      'g.start': 'البداية', 'g.sales': 'المبيعات والرومات', 'g.tickets': 'التذاكر', 'g.mod': 'الإشراف', 'g.brand': 'أدوات بريميوم', 'g.more': 'أخرى',
      'foot.tag': 'رومات منتجات وتذاكر طلب وتقييمات لمتاجر ديسكورد.', 'foot.product': 'المنتج', 'foot.help': 'المساعدة',
      'foot.terms': 'شروط الخدمة', 'foot.privacy': 'سياسة الخصوصية', 'foot.dev': 'المطوّر: joox.10 · © 2026'
    }
  };

  var current = 'en';
  function apply(lang) {
    current = lang;
    var d = D[lang];
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var k = el.getAttribute('data-i18n');
      if (d[k] == null) return;
      if (d[k].indexOf('<span') !== -1) el.innerHTML = d[k]; else el.textContent = d[k]; // strings come from this file only
    });
    document.querySelectorAll('[data-i18n-ph]').forEach(function (el) { var k = el.getAttribute('data-i18n-ph'); if (d[k]) el.setAttribute('placeholder', d[k]); });
    var btn = document.getElementById('lang');
    if (btn) { btn.textContent = lang === 'ar' ? 'EN' : 'عربي'; btn.setAttribute('aria-label', lang === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'); }
    try { localStorage.setItem('orderly-lang', lang); } catch (e) { /* storage can be blocked */ }
  }
  var saved = null;
  try { saved = localStorage.getItem('orderly-lang'); } catch (e) { /* ignore */ }
  var start = saved || ((navigator.language || '').toLowerCase().indexOf('ar') === 0 ? 'ar' : 'en');
  if (document.querySelector('[data-i18n]')) apply(start);
  var btn = document.getElementById('lang');
  if (btn) btn.addEventListener('click', function () { apply(current === 'ar' ? 'en' : 'ar'); });

  // highlight the current page in the header
  var page = (location.pathname.split('/').pop() || 'index.html').replace('.html', '');
  document.querySelectorAll('[data-nav]').forEach(function (a) { if (a.getAttribute('data-nav') === page) a.classList.add('on'); });

  // command search
  var q = document.getElementById('q');
  if (q) {
    q.addEventListener('input', function () {
      var term = q.value.trim().toLowerCase(), any = false;
      document.querySelectorAll('.cmd-row').forEach(function (r) { var hit = !term || r.textContent.toLowerCase().indexOf(term) !== -1; r.hidden = !hit; if (hit) any = true; });
      document.querySelectorAll('.cmd-group').forEach(function (g) { g.hidden = !g.querySelector('.cmd-row:not([hidden])'); });
      var none = document.getElementById('none'); if (none) none.hidden = any;
    });
  }
})();
