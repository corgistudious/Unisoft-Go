// Vietnamese / English UI runtime. Interface text lives in /locales/{en,vi}.json.
// Website (unisoftgo.com): English by default, visitor can switch to Vietnamese.
// Admin panel (admin.unisoftgo.com): Vietnamese by default, staff can switch to English.
export const LOCALES = ['vi', 'en'];

let dict = {};
let fallback = {};
let current = 'en';

function lookup(obj, key) {
  return key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), obj);
}

/** Only 'vi' and 'en' are accepted; anything else (missing, tampered storage) uses the default. */
export function resolveLocale(saved, def = 'en') {
  return LOCALES.includes(saved) ? saved : def;
}

/** t(key, vars) → string. Missing keys fall back to English, then to the key itself (caught by the tests). */
export function t(key, vars) {
  let s = lookup(dict, key);
  if (typeof s !== 'string') s = lookup(fallback, key);
  if (typeof s !== 'string') return key;
  return vars ? s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`)) : s;
}

export const lang = () => current;
const intlLocale = () => (current === 'vi' ? 'vi-VN' : 'en-US');

/**
 * Bilingual content field: pick(item, 'title') → item.title_vi when Vietnamese is active, else item.title_en.
 * Falls back to the other language when the preferred one is empty, so an item entered in one language still shows.
 */
export function pick(item, field) {
  if (!item) return '';
  const vi = item[`${field}_vi`];
  const en = item[`${field}_en`];
  const has = (v) => typeof v === 'string' && v.trim();
  if (current === 'vi') return has(vi) ? vi : (has(en) ? en : (item[field] ?? ''));
  return has(en) ? en : (has(vi) ? vi : (item[field] ?? ''));
}

export function formatDate(iso, opts = { year: 'numeric', month: 'short', day: 'numeric' }) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(intlLocale(), opts).format(d);
}
export const formatDateTime = (iso) => formatDate(iso, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const formatNumber = (n) => new Intl.NumberFormat(intlLocale()).format(n);

const cache = {};
/** Load (and cache) a locale; English is always loaded as the fallback table. */
export async function setLocale(locale, load) {
  const l = resolveLocale(locale);
  fallback = cache.en ||= await load('en');
  dict = l === 'en' ? fallback : (cache[l] ||= await load(l));
  current = l;
  return l;
}

/** Test helper. */
export function setStrings(obj, locale = 'en', fb = obj) { dict = obj; fallback = fb; current = locale; }
