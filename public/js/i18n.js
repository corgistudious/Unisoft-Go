// EN/VI translation runtime. English is always the default; Vietnamese only when the visitor picks it.
export const LOCALES = ['en', 'vi'];
export const DEFAULT_LOCALE = 'en';
export const STORAGE_KEY = 'usg.lang';

let dict = {};
let fallback = {};
let current = DEFAULT_LOCALE;
const listeners = new Set();

/** Validate a stored value; anything unexpected falls back to English (browser language is ignored on purpose). */
export function resolveLocale(saved) {
  return LOCALES.includes(saved) ? saved : DEFAULT_LOCALE;
}

function safeStorage(storage) {
  return {
    get: (k) => { try { return storage?.getItem(k) ?? null; } catch { return null; } },
    set: (k, v) => { try { storage?.setItem(k, v); } catch { /* private mode */ } },
  };
}

function lookup(obj, key) {
  return key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), obj);
}

/** t(key, vars) → string. Missing keys fall back to English, then to the key itself. */
export function t(key, vars) {
  let s = lookup(dict, key);
  if (typeof s !== 'string') s = lookup(fallback, key);
  if (typeof s !== 'string') return key;
  return vars ? s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`)) : s;
}

export const lang = () => current;

/** Pick a bilingual content field: pick(item, 'title') → item.title_vi (if VI and present) else item.title_en. */
export function pick(item, field) {
  if (!item) return '';
  const vi = item[`${field}_vi`];
  if (current === 'vi' && typeof vi === 'string' && vi.trim()) return vi;
  return item[`${field}_en`] ?? item[field] ?? '';
}

export function formatDate(iso, opts = { year: 'numeric', month: 'short', day: 'numeric' }) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(current === 'vi' ? 'vi-VN' : 'en-US', opts).format(d);
}
export const formatDateTime = (iso) => formatDate(iso, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
export const formatNumber = (n) => new Intl.NumberFormat(current === 'vi' ? 'vi-VN' : 'en-US').format(n);

export function onLocaleChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

/**
 * @param {{storage?: Storage, load: (locale: string) => Promise<object>, doc?: Document}} opts
 */
export function createI18n({ storage, load, doc }) {
  const store = safeStorage(storage);
  const cache = {};
  const get = async (l) => (cache[l] ||= await load(l));

  async function setLocale(next, { persist = true } = {}) {
    const l = resolveLocale(next);
    fallback = await get(DEFAULT_LOCALE);
    dict = l === DEFAULT_LOCALE ? fallback : await get(l);
    current = l;
    if (persist) store.set(STORAGE_KEY, l);
    if (doc) {
      doc.documentElement.lang = l;
      doc.title = t('meta.title');
      doc.querySelector('meta[name="description"]')?.setAttribute('content', t('meta.description'));
    }
    listeners.forEach((fn) => fn(l));
    return l;
  }

  return {
    init: () => setLocale(resolveLocale(store.get(STORAGE_KEY)), { persist: false }),
    setLocale,
  };
}
