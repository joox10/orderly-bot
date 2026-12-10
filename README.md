<div align="center">

# 🛒 Orderly

**A Discord sales & ticket bot — product rooms, order tickets, ratings, warnings and transcripts.**

[Support server](https://discord.gg/pWtsJxC4qH) · [Terms of Service](TERMS.md) · [Privacy Policy](PRIVACY.md) · Developer: `joox.10`

English · [العربية](#العربية)

</div>

## What it does
Members post in a **product room** → Orderly deletes the post and re-publishes it with the member's name and avatar, your mention (role / `@everyone` / `@here` / none) and **Order Now · Support · Warn** buttons, followed by a separator line.

- **Rooms** — per-room mention, ticket category and separator line. New rooms start as a *draft* with a live preview and a confirm button.
- **Tickets** — order and support tickets, claim, add/remove members, transfer, close with a reason, auto-close, ticket limit, order form, internal notes.
- **Ratings** — customers rate tickets and sellers.
- **Warnings & reports** — a Warn button under every post (members report, authorized staff warn), expiry, thresholds with timeout / role removal, DMs.
- **Whitelist** — two lists for roles **and** members: *No delete* (the bot ignores their posts) and *Mention allowed* (they may mention roles/members). Admins are not exempt automatically; `@everyone`/`@here` are never allowed.
- **Logs & transcripts** — a channel per log type; every closed ticket gets an HTML transcript with a searchable code (`TR-XXXX-XXXX`).
- **Per-server language** — English or Arabic with `/language`.
- **Owner alerts** — a DM when the bot lacks a permission somewhere.

Run `/help` for a menu with every command. New in 1.4: seller card as an image, `/ping`, optional ticket welcome image (`/welcome-image`), ops log channel (`OPS_LOG_CHANNEL_ID`). Developer/agent handoff: see `PROJECT.md`.

## Quick start (for server admins)
1. Add the bot and give it: View Channels, Send Messages, Manage Messages, Manage Webhooks, Attach Files, Embed Links, Read Message History, Manage Channels, Manage Roles, Moderate Members (for timeouts).
2. `/setup-room` → check the preview → confirm.
3. `/set-support`, `/set-logs`, optionally `/language`, `/whitelist`, `/warn-settings`.

## Self-hosting
> The source is **all rights reserved** (see [LICENSE](LICENSE)); this section is for the owner's own deployments.

Requirements: Node.js 20+, a MongoDB Atlas database, a Discord application with the **Message Content** privileged intent enabled.

```bash
cp .env.example .env     # fill in DISCORD_TOKEN, CLIENT_ID, MONGODB_URI
npm install
npm start                # slash commands are registered automatically on every start
```

Slash commands are synced on startup (global registration can take up to an hour to appear; set `DEV_GUILD_ID` for instant per-server registration while testing). `npm run deploy` registers them manually.

Translations live in `src/locales/{en,ar}`; `node scripts/check-i18n.js` verifies that every key exists in both languages.

## Legal
© 2026 joox.10 — all rights reserved. By using the bot you agree to the [Terms of Service](TERMS.md) and the [Privacy Policy](PRIVACY.md).

---

<div dir="rtl">

## العربية

**Orderly** بوت ديسكورد للبيع والتذاكر: رومات منتجات، تذاكر طلب ودعم، تقييمات، تحذيرات وبلاغات، ونسخ محادثات.

### بيعمل إيه
العضو بينشر في **روم منتجات** ← البوت بيمسح المنشور وينشره تاني باسم العضو وصورته مع المنشن اللي إنت حاططه وأزرار **اطلب الآن · الدعم · تحذير** وبعدها خط فاصل.

- **الرومات** — منشن وكاتجوري تذاكر وخط خاص لكل روم، والروم الجديد بيبدأ مسودة بمعاينة وزر تفعيل.
- **التذاكر** — طلب ودعم، استلام، إضافة/إزالة أعضاء، نقل، قفل بسبب، قفل تلقائي، حد للتذاكر، فورم طلب، ملاحظات داخلية.
- **التقييمات** — العميل بيقيّم التذكرة والبائع.
- **التحذيرات والبلاغات** — زر تحذير تحت كل منشور (العضو يبلّغ والمخوّل يحذّر)، مدة وحد أقصى وإجراء تلقائي.
- **القائمة البيضاء** — قائمتين للرتب **والأعضاء**: *بدون حذف* (البوت يتجاهل منشوراتهم) و*مسموح بالمنشن* (يقدروا يمنشنوا رتب وأعضاء). الأدمنز مش مستثنين تلقائي، و`@everyone`/`@here` ممنوعين للكل.
- **اللوجات والـ Transcripts** — روم لكل نوع لوج، وكل تذكرة بتتقفل بتاخد كود للبحث (`TR-XXXX-XXXX`).
- **لغة السيرفر** — إنجليزي أو عربي بأمر `/language`.

اكتب `/help` وهتلاقي قائمة فيها كل الأوامر.

### التشغيل
```bash
cp .env.example .env     # املأ DISCORD_TOKEN وCLIENT_ID وMONGODB_URI
npm install
npm start                # الأوامر بتتسجل تلقائي عند كل تشغيل
```
لازم تفعّل **Message Content Intent** من Developer Portal. تسجيل الأوامر العالمي ممكن ياخد لحد ساعة.

**الدعم:** https://discord.gg/pWtsJxC4qH · **المطوّر:** `joox.10` · جميع الحقوق محفوظة.

</div>
