// رومات المنتجات، المعاينة، عرض /rooms وأوامر إعدادات السيرفر (room.*, cfg.*, wl.*).
module.exports = {
  // ---- helpers / preview ----
  'room.src.own': 'خاص بالروم',
  'room.src.server': 'خط السيرفر',
  'room.src.default': 'الافتراضي',
  'room.sample_alt': 'مرفق تجريبي',
  'room.sample_text': 'ده منشور تجريبي. هيظهر بنفس الشكل بالظبط لما عضو ينشر في الروم، باسمه وصورته.',
  'room.pv.title': '## 👁️ معاينة الروم <#{channel}>',
  'room.pv.status': '**الحالة:** {status}',
  'room.pv.mention': '**المنشن:** {value}',
  'room.pv.category': '**كاتجوري التذاكر:** <#{id}>',
  'room.pv.line': '**الخط الفاصل:** {value}',
  'room.pv.footer': '-# المنشور الحقيقي هيظهر باسم وصورة صاحب الرسالة. الأزرار هنا للمعاينة فقط.',
  'room.status.enabled': '{ok} مفعّل',
  'room.status.draft': '🟡 مسودة (لسه مش شغال)',
  'room.confirm_prompt': 'تمام كده؟ فعّل الروم عشان يشتغل على الأعضاء، أو ألغِ المسودة.',
  'room.confirm_btn': 'تفعيل الروم',
  'room.cancel_btn': 'إلغاء',
  'room.need_manage': 'محتاج صلاحية Manage Server.',
  'room.gone': 'الروم ده اتحذف من النظام.',
  'room.log.enabled_title': '## {e} روم اتفعّل',
  'room.log.enabled_body': '**الروم:** <#{channel}>\n**بواسطة:** <@{user}>\n**المنشن:** {mention}',
  'room.enabled_done': '{e} تم تفعيل <#{channel}>. الروم شغال دلوقتي.',
  'room.log.draft_title': '## {e} مسودة روم اتلغت',
  'room.log.draft_body': '**الروم:** <#{channel}>\n**بواسطة:** <@{user}>',
  'room.draft_cancelled': '{e} تم إلغاء المسودة.',

  // ---- /rooms ----
  'room.prob.room_deleted': 'الروم اتحذف',
  'room.prob.missing': 'ناقص: {list}',
  'room.prob.cat_deleted': 'الكاتجوري اتحذف',
  'room.prob.cat_missing': 'الكاتجوري ناقص: {list}',
  'room.badge.draft': '🟡 مسودة',
  'room.badge.issue': '🔴 فيه مشكلة',
  'room.badge.ok': '🟢 شغال',
  'room.list.title': '## {e} رومات المنتجات',
  'room.list.rooms': '**الرومات:** {total} (مفعّل {enabled} · مسودة {drafts})',
  'room.list.support': '**رتبة الدعم:** {value}',
  'room.list.logs': '**اللوجات:** {value}',
  'room.list.logs_default': 'الافتراضي <#{id}>',
  'room.list.logs_none': 'بدون افتراضي',
  'room.list.line': '**الخط الافتراضي للسيرفر:** {value}',
  'room.list.line_image': 'صورة محددة',
  'room.list.line_text': 'النص الافتراضي',
  'room.list.empty': 'مفيش رومات. ابدأ بـ `/setup-room`.',
  'room.list.problems': '**{e} المشاكل:** {list}',
  'room.prev': 'السابق',
  'room.next': 'التالي',

  // ---- product room handler ----
  'room.act.delete': 'حذف رسالة عضو في روم منتجات',
  'room.act.post': 'نشر المنشور البديل عن طريق الويب هوك',
  'room.act.line': 'إرسال الخط الفاصل',
  'room.log.mention_title': '## {e} رسالة اتحذفت (منشن)',
  'room.log.mention_body': '**العضو:** <@{user}> (`{user}`)\n**الروم:** <#{channel}>',
  'room.dm.empty': '{e} رسالتك في <#{channel}> اتحذفت لأنها مفيهاش نص أو ملفات.',
  'room.dm.banned': '{e} رسالتك في <#{channel}> اتحذفت لأنها فيها كلمة ممنوعة.',
  'room.log.banned_title': '## {e} رسالة اتحذفت (كلمة ممنوعة)',
  'room.log.banned_body': '**العضو:** <@{user}> (`{user}`)\n**الروم:** <#{channel}>\n**الكلمة:** ||{word}||',
  'room.dm.cooldown': '{e} استنى **{seconds} ثانية** قبل ما تنشر منشور تاني في <#{channel}>.',
  'room.reply_to': '-# ↪ رد على [رسالة](<{url}>)',
  'room.skipped': '-# {e} ملفات تعذّر نقلها (أكبر من الحد المسموح): {files}',
  'room.list_sep': '، ',
  'room.dm.failed': '{e} تعذّر نشر رسالتك في <#{channel}>. دي نسخة منها:\n\n{content}',
  'room.log.copied_title': '## {e} منشور اتنسخ',
  'room.log.copied_body': '**صاحب المنشور:** <@{user}> (`{user}`)\n**الروم:** <#{channel}>\n**المنشور:** [اضغط هنا]({url})\n**المرفقات:** {count}',

  // ---- /setup-room ----
  'room.setup.err_role_needed': 'لازم تحدد رتبة واحدة على الأقل في `role` لما تختار منشن رتبة.',
  'room.setup.err_role_extra': 'الرتب بتتحدد بس مع نوع المنشن "رتبة".',
  'room.setup.err_everyone_role': 'اختار `@everyone` من خيار المنشن بدل الرتبة دي.',
  'room.setup.err_line_type': 'صورة الخط لازم تكون PNG / JPG / GIF / WEBP.',
  'room.setup.err_line_size': 'صورة الخط أكبر من 8MB.',
  'room.setup.err_perms': 'البوت ناقصه صلاحيات:\n{lines}',
  'room.setup.perm_channel': 'في <#{id}>: `{list}`',
  'room.setup.perm_category': 'في الكاتجوري <#{id}>: `{list}`',
  'room.setup.err_other_guild': 'الروم ده مش تابع للسيرفر ده.',
  'room.setup.err_download': 'تعذّر تحميل صورة الخط. حاول تاني.',
  'room.setup.log_title': '## {e} إعداد روم',
  'room.setup.log_body': '**الروم:** <#{channel}>\n**الحالة:** {status}\n**المنشن:** {mention}\n**بواسطة:** <@{user}>',
  'room.setup.status_enabled': 'مفعّل (تعديل)',
  'room.setup.status_draft': 'مسودة',

  // ---- /room-preview ----
  'room.preview.err_not_added': 'الروم ده مش مضاف. استخدم `/setup-room`.',

  // ---- /remove-room ----
  'room.remove.err_not_enabled': 'الروم ده مش متفعّل أصلًا.',
  'room.remove.done': 'تم حذف <#{channel}> من النظام. التذاكر المفتوحة مش هتتأثر.',
  'room.remove.log_title': '## 🗑️ روم منتجات اتحذف من النظام',
  'room.remove.log_body': '**الروم:** <#{channel}>\n**بواسطة:** <@{user}>',

  // ---- /set-line ----
  'cfg.line.removed': 'تم إزالة صورة الخط.',
  'cfg.line.err_none': 'ارفع صورة في خيار `image` أو استخدم `remove`.',
  'cfg.line.err_type': 'الملف لازم يكون صورة PNG / JPG / GIF / WEBP.',
  'cfg.line.err_size': 'الصورة أكبر من 8MB.',
  'cfg.line.err_download': 'تعذّر تحميل الصورة. حاول تاني.',
  'cfg.line.saved': 'تم حفظ صورة الخط، وهتتبعت بعد كل منشور جديد.',

  // ---- /post-cooldown ----
  'cfg.cooldown.set': 'لازم يعدّي **{seconds} ثانية** بين منشورين لنفس العضو.',
  'cfg.cooldown.off': 'تم إيقاف كولداون المنشورات.',

  // ---- /banned-words ----
  'cfg.words.empty': 'مفيش كلمات ممنوعة.',
  'cfg.words.exists': 'الكلمة موجودة بالفعل.',
  'cfg.words.max': 'وصلت للحد الأقصى (100 كلمة).',
  'cfg.words.added': 'تمت الإضافة.',
  'cfg.words.missing': 'الكلمة مش في القائمة.',
  'cfg.words.removed': 'تمت الإزالة.',
  'cfg.words.sep': '، ',

  // ---- /set-logs ----
  'cfg.logs.default': 'افتراضي',
  'cfg.logs.bot_missing': 'البوت ناقصه في <#{channel}>: `{list}`',
  'cfg.logs.changed_title': '## {e} روم لوج اتغيّر',
  'cfg.logs.changed_body': '**النوع:** {type}\n**الروم:** {room}\n**بواسطة:** <@{user}>',
  'cfg.logs.removed': 'اتشال',
  'cfg.logs.err_pick': 'حدد `channel` أو `clear`.',
  'cfg.logs.default_suffix': '<#{id}> (افتراضي)',
  'cfg.logs.title': '## {e} رومات اللوجات',
  'cfg.logs.default_row': '**الافتراضي:** {value}',
  'cfg.logs.footer': '-# كل اللوجات بتتخزن كمان في قاعدة البيانات حتى لو مفيش روم.',

  // ---- /set-support ----
  'cfg.support.err_everyone': 'مينفعش تختار @everyone كرتبة دعم.',
  'cfg.support.set': 'رتبة الدعم أصبحت <@&{id}>. هتتضاف تلقائيًا لكل تذكرة جديدة.',

  // ---- /set-ratings ----
  'cfg.ratings.bot_missing': 'البوت ناقصه في <#{channel}>: `{list}`',
  'cfg.ratings.set': 'روم التقييمات أصبح <#{channel}>.',

  // ---- /ticket-limit ----
  'cfg.limit.set': 'الحد الأقصى للتذاكر المفتوحة لكل عميل أصبح **{amount}**. (ومسموح تذكرة واحدة فقط لكل منشور)',

  // ---- /auto-close ----
  'cfg.autoclose.set': 'أي تذكرة بدون نشاط لمدة **{hours} ساعة** هتتقفل تلقائيًا (والتقييم بيتبعت للعميل).',
  'cfg.autoclose.off': 'تم إيقاف الإغلاق التلقائي.',

  // ---- /whitelist ----
  'wl.kind.bypass': 'بدون حذف',
  'wl.kind.mention': 'مسموح بالمنشن',
  'wl.title': '## {e} القائمة البيضاء',
  'wl.list_row': '**{label}:**\n{value}',
  'wl.footer': '-# الأدمن مش مستثنى تلقائيًا. @everyone / @here مش مسموحين لأي حد.',
  'wl.err_pick': 'اختار `role` أو `user`.',
  'wl.err_both': 'اختار واحد بس: رتبة أو عضو.',
  'wl.err_everyone': 'مينفعش تضيف @everyone للقائمة البيضاء.',
  'wl.err_bot': 'مينفعش تضيف بوت للقائمة البيضاء.',
  'wl.already': '{mention} موجود بالفعل في **{label}**.',
  'wl.log_title': '## {e} القائمة البيضاء اتحدّثت',
  'wl.log_added': '**اتضاف:** {mention}\n**القائمة:** {label}\n**بواسطة:** <@{user}>',
  'wl.log_removed': '**اتشال:** {mention}\n**القائمة:** {label}\n**بواسطة:** <@{user}>',
  'wl.added': 'تمت إضافة {mention} إلى **{label}**.',
  'wl.not_in': '{mention} مش موجود في **{label}**.',
  'wl.removed': 'تمت إزالة {mention} من **{label}**.',
};
