// Product rooms, room preview, /rooms overview and server-config commands (room.*, cfg.*, wl.*).
module.exports = {
  // ---- helpers / preview ----
  'room.src.own': 'This room only',
  'room.src.server': 'Server line',
  'room.src.default': 'Default',
  'room.sample_alt': 'Sample attachment',
  'room.sample_text': 'This is a sample post. It will look exactly like this when a member posts in the room, with their name and avatar.',
  'room.pv.title': '## 👁️ Room preview <#{channel}>',
  'room.pv.status': '**Status:** {status}',
  'room.pv.mention': '**Mention:** {value}',
  'room.pv.category': '**Ticket category:** <#{id}>',
  'room.pv.line': '**Separator line:** {value}',
  'room.pv.footer': '-# The real post will appear with the sender\'s name and avatar. Buttons here are for preview only.',
  'room.status.enabled': '{ok} Enabled',
  'room.status.draft': '🟡 Draft (not live yet)',
  'room.confirm_prompt': 'All good? Enable the room so it starts working on members, or cancel the draft.',
  'room.confirm_btn': 'Enable room',
  'room.cancel_btn': 'Cancel',
  'room.need_manage': 'You need the Manage Server permission.',
  'room.gone': 'This room was removed from the system.',
  'room.log.enabled_title': '## {e} Room enabled',
  'room.log.enabled_body': '**Room:** <#{channel}>\n**By:** <@{user}>\n**Mention:** {mention}',
  'room.enabled_done': '{e} <#{channel}> is enabled. The room is live now.',
  'room.log.draft_title': '## {e} Room draft cancelled',
  'room.log.draft_body': '**Room:** <#{channel}>\n**By:** <@{user}>',
  'room.draft_cancelled': '{e} Draft cancelled.',

  // ---- /rooms ----
  'room.prob.room_deleted': 'Room was deleted',
  'room.prob.missing': 'Missing: {list}',
  'room.prob.cat_deleted': 'Category was deleted',
  'room.prob.cat_missing': 'Category missing: {list}',
  'room.badge.draft': '🟡 Draft',
  'room.badge.issue': '🔴 Has a problem',
  'room.badge.ok': '🟢 Running',
  'room.list.title': '## {e} Product rooms',
  'room.list.rooms': '**Rooms:** {total} ({enabled} enabled · {drafts} drafts)',
  'room.list.support': '**Support role:** {value}',
  'room.list.logs': '**Logs:** {value}',
  'room.list.logs_default': 'Default <#{id}>',
  'room.list.logs_none': 'No default',
  'room.list.line': '**Server default line:** {value}',
  'room.list.line_image': 'Custom image',
  'room.list.line_text': 'Default text',
  'room.list.empty': 'No rooms yet. Start with `/setup-room`.',
  'room.list.problems': '**{e} Problems:** {list}',
  'room.prev': 'Previous',
  'room.next': 'Next',

  // ---- product room handler (member DMs, logs, owner-alert action names) ----
  'room.act.delete': 'Deleting a member message in a product room',
  'room.act.post': 'Re-posting the message through the webhook',
  'room.act.line': 'Sending the separator line',
  'room.log.mention_title': '## {e} Message deleted (mention)',
  'room.log.mention_body': '**Member:** <@{user}> (`{user}`)\n**Room:** <#{channel}>',
  'room.dm.empty': '{e} Your message in <#{channel}> was deleted because it had no text or files.',
  'room.dm.banned': '{e} Your message in <#{channel}> was deleted because it contains a banned word.',
  'room.log.banned_title': '## {e} Message deleted (banned word)',
  'room.log.banned_body': '**Member:** <@{user}> (`{user}`)\n**Room:** <#{channel}>\n**Word:** ||{word}||',
  'room.dm.cooldown': '{e} Please wait **{seconds} seconds** before posting again in <#{channel}>.',
  'room.reply_to': '-# ↪ Reply to [a message](<{url}>)',
  'room.skipped': '-# {e} Files that could not be moved (over the size limit): {files}',
  'room.list_sep': ', ',
  'room.dm.failed': '{e} Could not post your message in <#{channel}>. Here is a copy of it:\n\n{content}',
  'room.log.copied_title': '## {e} Post copied',
  'room.log.copied_body': '**Post author:** <@{user}> (`{user}`)\n**Room:** <#{channel}>\n**Post:** [Click here]({url})\n**Attachments:** {count}',

  // ---- /setup-room ----
  'room.setup.err_role_needed': 'Pick at least one role in `role` when you choose a role mention.',
  'room.setup.err_role_extra': 'Roles can only be set with the "role" mention type.',
  'room.setup.err_everyone_role': 'Choose `@everyone` in the mention option instead of this role.',
  'room.setup.err_line_type': 'The line image must be PNG / JPG / GIF / WEBP.',
  'room.setup.err_line_size': 'The line image is larger than 8MB.',
  'room.setup.err_perms': 'The bot is missing permissions:\n{lines}',
  'room.setup.perm_channel': 'In <#{id}>: `{list}`',
  'room.setup.perm_category': 'In category <#{id}>: `{list}`',
  'room.setup.err_other_guild': 'This room does not belong to this server.',
  'room.setup.err_download': 'Could not download the line image. Try again.',
  'room.setup.log_title': '## {e} Room setup',
  'room.setup.log_body': '**Room:** <#{channel}>\n**Status:** {status}\n**Mention:** {mention}\n**By:** <@{user}>',
  'room.setup.status_enabled': 'Enabled (edited)',
  'room.setup.status_draft': 'Draft',

  // ---- /room-preview ----
  'room.preview.err_not_added': 'This room is not added. Use `/setup-room`.',

  // ---- /remove-room ----
  'room.remove.err_not_enabled': 'This room is not enabled.',
  'room.remove.done': '<#{channel}> was removed from the system. Open tickets are not affected.',
  'room.remove.log_title': '## 🗑️ Product room removed from the system',
  'room.remove.log_body': '**Room:** <#{channel}>\n**By:** <@{user}>',

  // ---- /set-line ----
  'cfg.line.removed': 'The line image was removed.',
  'cfg.line.err_none': 'Upload an image in the `image` option or use `remove`.',
  'cfg.line.err_type': 'The file must be a PNG / JPG / GIF / WEBP image.',
  'cfg.line.err_size': 'The image is larger than 8MB.',
  'cfg.line.err_download': 'Could not download the image. Try again.',
  'cfg.line.saved': 'The line image was saved. It will be sent after every new post.',

  // ---- /post-cooldown ----
  'cfg.cooldown.set': 'There must be **{seconds} seconds** between two posts by the same member.',
  'cfg.cooldown.off': 'Post cooldown turned off.',

  // ---- /banned-words ----
  'cfg.words.empty': 'No banned words.',
  'cfg.words.exists': 'The word is already in the list.',
  'cfg.words.max': 'You reached the limit (100 words).',
  'cfg.words.added': 'Added.',
  'cfg.words.missing': 'The word is not in the list.',
  'cfg.words.removed': 'Removed.',
  'cfg.words.sep': ', ',

  // ---- /set-logs ----
  'cfg.logs.default': 'Default',
  'cfg.logs.bot_missing': 'The bot is missing in <#{channel}>: `{list}`',
  'cfg.logs.changed_title': '## {e} Log room changed',
  'cfg.logs.changed_body': '**Type:** {type}\n**Room:** {room}\n**By:** <@{user}>',
  'cfg.logs.removed': 'Removed',
  'cfg.logs.err_pick': 'Pick a `channel` or `clear`.',
  'cfg.logs.default_suffix': '<#{id}> (default)',
  'cfg.logs.title': '## {e} Log rooms',
  'cfg.logs.default_row': '**Default:** {value}',
  'cfg.logs.footer': '-# All logs are also stored in the database even if there is no room.',

  // ---- /set-support ----
  'cfg.support.err_everyone': 'You cannot choose @everyone as the support role.',
  'cfg.support.set': 'The support role is now <@&{id}>. It will be added automatically to every new ticket.',

  // ---- /set-ratings ----
  'cfg.ratings.bot_missing': 'The bot is missing in <#{channel}>: `{list}`',
  'cfg.ratings.set': 'The ratings room is now <#{channel}>.',

  // ---- /ticket-limit ----
  'cfg.limit.set': 'The maximum open tickets per customer is now **{amount}**. (Only one ticket per post is allowed.)',

  // ---- /auto-close ----
  'cfg.autoclose.set': 'Any ticket with no activity for **{hours} hours** will be closed automatically (the rating is sent to the customer).',
  'cfg.autoclose.off': 'Auto-close turned off.',

  // ---- /whitelist ----
  'wl.kind.bypass': 'No delete',
  'wl.kind.mention': 'Mention allowed',
  'wl.title': '## {e} Whitelist',
  'wl.list_row': '**{label}:**\n{value}',
  'wl.footer': '-# Admins are not exempt automatically. @everyone / @here are never allowed.',
  'wl.err_pick': 'Pick a `role` or a `user`.',
  'wl.err_both': 'Pick only one: a role or a user.',
  'wl.err_everyone': 'You cannot whitelist @everyone.',
  'wl.err_bot': 'Bots cannot be whitelisted.',
  'wl.already': '{mention} is already in **{label}**.',
  'wl.log_title': '## {e} Whitelist updated',
  'wl.log_added': '**Added:** {mention}\n**List:** {label}\n**By:** <@{user}>',
  'wl.log_removed': '**Removed:** {mention}\n**List:** {label}\n**By:** <@{user}>',
  'wl.added': '{mention} added to **{label}**.',
  'wl.not_in': '{mention} is not in **{label}**.',
  'wl.removed': '{mention} removed from **{label}**.',
};
