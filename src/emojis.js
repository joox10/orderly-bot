// ═══════════════════════════════════════════════════════════════════
//  كل الإيموجيز اللي البوت بيستخدمها في مكان واحد.
//  بدّل أي قيمة بإيموجي بتاعك واعمل Restart للبوت:
//
//      عادي   : '<:اسم:123456789012345678>'
//      متحرك  : '<a:اسم:123456789012345678>'
//
//  💡 الأفضل ترفع إيموجيزك في Developer Portal ← تطبيقك ← Emojis
//     (Application Emojis) عشان تشتغل في أي سيرفر البوت فيه.
//     ولو رفعتها في سيرفر عادي، البوت لازم يكون موجود في السيرفر ده.
//  (كلمة اسم لازم تكون إنجليزي بدون مسافات، والرقم هو الـ ID بتاع الإيموجي)
// ═══════════════════════════════════════════════════════════════════

const E = {
  // ── أزرار رسالة المنشور ──
  order: '🛒',            // زر Order Now
  support: '🛟',          // زر الدعم
  sold: '🏷️',             // زر تم البيع

  // ── داخل التذكرة ──
  panelOrder: '🛒',       // عنوان تذكرة الطلب
  panelSupport: '🛟',     // عنوان تذكرة الدعم
  customer: '👤',         // العميل
  seller: '🏪',           // صاحب المنشور / البائع
  link: '🔗',             // رابط المنشور
  ticket: '🎫',           // رقم التذكرة / تذكرة جديدة
  form: '📋',             // بيانات الطلب
  claim: '🙋',            // زر استلام التذكرة
  unclaim: '↩️',          // زر إلغاء الاستلام
  close: '🔒',            // زر إغلاق التذكرة
  lock: '🔒',             // رسائل الإغلاق
  wave: '👋',             // الترحيب
  pick: '📌',             // اختيار سبب الإغلاق
  wait: '⏳',             // جاري التنفيذ
  note: '📝',             // الملاحظات الداخلية
  file: '📎',             // الملفات / Transcript
  comment: '💬',          // تعليق التقييم

  // ── قائمة الدعم ──
  addMember: '➕',
  removeMember: '➖',
  rename: '✏️',
  transfer: '📤',
  reload: '🔄',

  // ── أسباب الإغلاق ──
  reasonUnavailable: '📦',
  reasonNoReply: '🔕',
  reasonMistake: '🙈',
  reasonCompleted: '✅',
  reasonDuplicate: '🔁',
  reasonTimeout: '⏳',
  reasonOther: '📝',

  // ── التقييم ──
  star: '⭐',
  starEmpty: '☆',

  // ── حالات عامة ──
  ok: '✅',
  err: '❌',
  warn: '⚠️',
  info: 'ℹ️',

  // ── الأوامر والإدارة ──
  help: '📖',
  dev: '👨‍💻',
  list: '📋',
  settings: '⚙️',
  stats: '📊',
  trash: '🗑️',
  shield: '🛡️',
  blacklist: '🚫',
  cooldown: '⏱️',
  words: '🔇',
  messages: '✉️',
  first: '🥇',
  second: '🥈',
  third: '🥉',
};

/** Turns an emoji string into the object Discord expects for buttons / select options. */
function comp(emoji) {
  const m = /^<(a?):(\w+):(\d+)>$/.exec(String(emoji).trim());
  return m ? { id: m[3], name: m[2], animated: m[1] === 'a' } : { name: String(emoji).trim() };
}

module.exports = { E, comp };
