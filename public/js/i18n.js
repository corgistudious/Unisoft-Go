// English-only UI strings. All interface text lives in /locales/en.json so wording stays consistent.
export const LOCALE = 'en';

let dict = {};

function lookup(obj, key) {
  return key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), obj);
}

/** t(key, vars) → string. Missing keys return the key itself (caught by the test suite). */
export function t(key, vars) {
  const s = lookup(dict, key);
  if (typeof s !== 'string') return key;
  return vars ? s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`)) : s;
}

/** Content text field: pick(item, 'title') → item.title_en (content is stored in *_en columns). */
export function pick(item, field) {
  if (!item) return '';
  return item[`${field}_en`] ?? item[field] ?? '';
}

export function formatDate(iso, opts = { year: 'numeric', month: 'short', day: 'numeric' }) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', opts).format(d);
}
export const formatDateTime = (iso) => formatDate(iso, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const formatNumber = (n) => new Intl.NumberFormat('en-US').format(n);

/** Load the English string table once. */
export async function loadStrings(load) {
  dict = await load();
  return dict;
}
export function setStrings(obj) { dict = obj; }
