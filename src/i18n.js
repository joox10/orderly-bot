// Per-server language (English / Arabic). Strings live in src/locales/{en,ar}.js as flat
// key -> string maps with {var} placeholders.
//   const t = await i18n.forGuild(guildId);   t('key', { var })   t.lang
//   i18n.tr(lang, 'key', { var })
const db = require('./db');
const locales = { en: require('./locales/en'), ar: require('./locales/ar') };

const DEFAULT_LANG = 'en';
const LANGS = Object.keys(locales);

const normalize = (lang) => (locales[lang] ? lang : DEFAULT_LANG);

/** Replaces {vars}; unknown placeholders are left untouched. */
const fill = (template, vars) =>
  (vars ? template.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m)) : template);

/** Translate `key` for `lang`. Falls back to English, then to the key itself. */
function tr(lang, key, vars) {
  const str = locales[normalize(lang)][key] ?? locales[DEFAULT_LANG][key];
  return fill(str === undefined ? key : str, vars);
}

/** The server's language ('en' | 'ar'). Settings are cached by db.getSettings. */
async function getLang(guildId) {
  if (!guildId) return DEFAULT_LANG;
  try {
    const settings = await db.getSettings(guildId);
    return normalize(settings?.language);
  } catch {
    return DEFAULT_LANG;
  }
}

/** A translate function bound to a language: t(key, vars), t.lang. */
function forLang(lang) {
  const l = normalize(lang);
  const t = (key, vars) => tr(l, key, vars);
  t.lang = l;
  return t;
}

async function forGuild(guildId) {
  return forLang(await getLang(guildId));
}

/** Text direction for generated HTML. */
const dir = (lang) => (normalize(lang) === 'ar' ? 'rtl' : 'ltr');

module.exports = { DEFAULT_LANG, LANGS, tr, fill, getLang, forLang, forGuild, dir };
