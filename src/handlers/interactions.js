const ui = require('../utils/ui');
const i18n = require('../i18n');
const opsLog = require('../utils/opsLog');
const tickets = require('../features/tickets');
const rating = require('../features/rating');
const warnings = require('../features/warnings');
const seller = require('../features/seller');
const rooms = require('../features/rooms');
const form = require('../commands/set-form');
const payments = require('../commands/set-payments');
const help = require('../commands/help');
const message = require('../commands/message');
const audit = require('../features/audit');

async function route(i) {
  // ----- autocomplete -----
  if (i.isAutocomplete()) {
    const cmd = i.client.commands.get(i.commandName);
    return cmd?.autocomplete?.(i);
  }

  // ----- slash commands -----
  if (i.isChatInputCommand()) {
    const cmd = i.client.commands.get(i.commandName);
    if (!cmd) return;
    await cmd.execute(i);
    return audit.afterCommand(i);
  }

  const id = i.customId ?? '';

  // ----- buttons -----
  if (i.isButton()) {
    if (id === 'order') return tickets.onOrderButton(i);
    if (id === 'support') return tickets.onSupportButton(i);
    if (id === 'warn') return warnings.onWarnButton(i);
    if (id === 'sold') return seller.onSoldButton(i);
    if (id === 'ticket:claim') return tickets.onClaim(i);
    if (id === 'ticket:close') return tickets.onCloseButton(i);
    if (id.startsWith('rate:') || id.startsWith('srate:')) return rating.onRateButton(i);
    if (id.startsWith('room_confirm:')) return rooms.onRoomConfirm(i);
    if (id.startsWith('room_cancel:')) return rooms.onRoomCancel(i);
    if (id.startsWith('rooms_page:')) return rooms.onRoomsPage(i);
    if (id === 'rooms_noop') return i.deferUpdate();
  }

  // ----- string selects -----
  if (i.isStringSelectMenu()) {
    if (id === 'help:menu') return help.onMenu(i);
    if (id === 'ticket:menu') return tickets.onSupportMenu(i);
    if (id === 'ticket:close_reason') return tickets.onCloseReason(i);
  }

  // ----- channel selects -----
  if (i.isChannelSelectMenu()) {
    if (id === 'ticket:transfer') return tickets.onTransferPicked(i);
  }

  // ----- user selects -----
  if (i.isUserSelectMenu()) {
    if (id === 'ticket:add') return tickets.onMemberPicked(i, true);
    if (id === 'ticket:remove') return tickets.onMemberPicked(i, false);
  }

  // ----- modals -----
  if (i.isModalSubmit()) {
    if (id === 'ticket:rename_modal') return tickets.onRenameModal(i);
    if (id === 'ticket:close_modal') return tickets.onCloseModal(i);
    if (id.startsWith('rate_modal:') || id.startsWith('srate_modal:')) return rating.onRateModal(i);
    if (id === 'order_form') return tickets.onOrderForm(i);
    if (id.startsWith('warn_modal:')) return warnings.onWarnModal(i);
    if (id === 'setform_modal') return form.onModal(i).then(() => audit.afterModal(i));
    if (id === 'setpay_modal') return payments.onModal(i).then(() => audit.afterModal(i));
    if (id.startsWith('msg_modal:')) return message.onModal(i);
  }
}

module.exports = async function onInteraction(i) {
  try {
    await route(i);
  } catch (e) {
    console.error('[interaction]', i.customId ?? i.commandName, e);
    opsLog.error(`interaction ${i.commandName ? `/${i.commandName}` : i.customId ?? ''}`, e, {
      Server: i.guild ? `${i.guild.name} (${i.guild.id})` : null, User: i.user?.id, Channel: i.channelId,
    });
    try {
      if (i.isRepliable()) await ui.say(i, 'err', (await i18n.forGuild(i.guildId))('common.unexpected_error'));
    } catch {
      /* nothing else we can do */
    }
  }
};
