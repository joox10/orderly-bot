// Customisable bot messages (per server, edited with /message). Defaults live in src/locales
// (msg.default.<type>) so each language has its own; a stored custom text is used as-is.
const { E } = require('../emojis');
const i18n = require('../i18n');

const TYPES = {
  welcome: { vars: ['{user}', '{seller}', '{ticket}'] },
  warning: { vars: ['{user}', '{channel}'] },
  rating: { vars: ['{ticket}', '{reason}'] },
};

const MAX_LENGTH = 1000;

/** Replaces {vars}; unknown placeholders are left untouched. */
const fill = (template, vars) => template.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));

/** Human name of a message type in `lang` (keys msg.label.welcome / warning / rating). */
const label = (lang, type) => i18n.tr(lang, `msg.label.${type}`);

/** The built-in text of `type` in `lang` (keys msg.default.welcome / warning / rating). */
const defaultText = (lang, type) => i18n.tr(lang, `msg.default.${type}`, { wave: E.wave, warn: E.warn });

/** The server's custom text for `type` (or the default in its language), with variables filled in. */
function get(settings, type, vars = {}) {
  const custom = settings.messages?.[type];
  return fill(custom || defaultText(settings.language, type), vars);
}

/** Template as stored (custom or default), for editing. */
const template = (settings, type) => settings.messages?.[type] || defaultText(settings.language, type);

module.exports = { TYPES, MAX_LENGTH, get, template, fill, label, defaultText };
