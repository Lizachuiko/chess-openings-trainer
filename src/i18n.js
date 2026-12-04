/*
 * Minimal i18n. Locale files register themselves on window.TRAINER_LOCALES.
 *
 * Language priority:
 *   1. ?lang=xx in the URL
 *   2. the choice saved by the language toggle (localStorage)
 *   3. window.TRAINER_CONFIG.defaultLang (set in the optional, git-ignored config.local.js)
 *   4. English
 */
const SUPPORTED_LANGS = ['en', 'ru'];
const LANG_STORAGE_KEY = 'chess-openings-trainer.lang';

let currentLang = detectLang();

function detectLang() {
  const fromUrl = new URLSearchParams(window.location.search).get('lang');
  if (SUPPORTED_LANGS.includes(fromUrl)) return fromUrl;
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (SUPPORTED_LANGS.includes(saved)) return saved;
  } catch (e) {
    /* storage can be unavailable (private mode, sandboxed frames) */
  }
  const configured = (window.TRAINER_CONFIG || {}).defaultLang;
  return SUPPORTED_LANGS.includes(configured) ? configured : 'en';
}

function saveLang(lang) {
  currentLang = lang;
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch (e) {
    /* ignore: the toggle still works for this page view */
  }
}

function lookup(obj, key) {
  return key.split('.').reduce((node, part) => (node == null ? undefined : node[part]), obj);
}

/**
 * Translate a key. Locale entries are either plain values or functions
 * that receive `params` and return a string (used for grammar-dependent text).
 * Falls back to English, then to the key itself.
 */
function t(key, params) {
  const locales = window.TRAINER_LOCALES || {};
  let value = lookup(locales[currentLang], key);
  if (value === undefined) value = lookup(locales.en, key);
  if (value === undefined) return key;
  return typeof value === 'function' ? value(params) : value;
}

/** Render a message descriptor: [key, params]. */
function tm(message) {
  return t(message[0], message[1]);
}
