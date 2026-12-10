import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createI18n, t, lang, pick, resolveLocale, STORAGE_KEY } from '../public/js/i18n.js';

const en = JSON.parse(readFileSync(new URL('../src/locales/en.json', import.meta.url), 'utf8'));
const vi = JSON.parse(readFileSync(new URL('../src/locales/vi.json', import.meta.url), 'utf8'));
const load = async (l) => ({ en, vi }[l]);

function memoryStorage(initial = {}) {
  const m = new Map(Object.entries(initial));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m };
}
function fakeDoc() {
  const meta = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
  return { documentElement: { lang: 'xx' }, title: '', querySelector: () => meta, meta };
}

test('new visitors always get English, whatever the browser language', async () => {
  const original = globalThis.navigator;
  Object.defineProperty(globalThis, 'navigator', { value: { language: 'vi-VN', languages: ['vi-VN', 'vi'] }, configurable: true });
  try {
    const doc = fakeDoc();
    const i18n = createI18n({ storage: memoryStorage(), load, doc });
    await i18n.init();
    assert.equal(lang(), 'en');
    assert.equal(doc.documentElement.lang, 'en');
    assert.equal(t('nav.home'), 'Home');
    assert.equal(doc.title, en.meta.title);
  } finally {
    Object.defineProperty(globalThis, 'navigator', { value: original, configurable: true });
  }
});

test('switching to Vietnamese updates strings and <html lang>, and persists', async () => {
  const storage = memoryStorage();
  const doc = fakeDoc();
  const i18n = createI18n({ storage, load, doc });
  await i18n.init();
  await i18n.setLocale('vi');
  assert.equal(lang(), 'vi');
  assert.equal(t('nav.home'), 'Trang chủ');
  assert.equal(doc.documentElement.lang, 'vi');
  assert.equal(storage.getItem(STORAGE_KEY), 'vi');
  // A later visit restores the saved choice.
  const again = createI18n({ storage, load, doc: fakeDoc() });
  await again.init();
  assert.equal(lang(), 'vi');
  await again.setLocale('en');
  assert.equal(storage.getItem(STORAGE_KEY), 'en');
});

test('invalid or tampered saved locale falls back to English', async () => {
  for (const bad of ['fr', 'VI', '<script>', '', 'en-US']) {
    assert.equal(resolveLocale(bad), 'en');
    const i18n = createI18n({ storage: memoryStorage({ [STORAGE_KEY]: bad }), load });
    await i18n.init();
    assert.equal(lang(), 'en');
  }
  // Storage that throws (private mode) still works.
  const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const i18n = createI18n({ storage: throwing, load });
  await i18n.init();
  await i18n.setLocale('vi');
  assert.equal(lang(), 'vi');
  await i18n.setLocale('en');
});

test('bilingual content falls back to English when Vietnamese is missing', async () => {
  const i18n = createI18n({ storage: memoryStorage(), load });
  await i18n.setLocale('vi');
  assert.equal(pick({ title_en: 'Hello', title_vi: 'Xin chào' }, 'title'), 'Xin chào');
  assert.equal(pick({ title_en: 'Hello', title_vi: '' }, 'title'), 'Hello');
  assert.equal(pick({ title_en: 'Hello', title_vi: '   ' }, 'title'), 'Hello');
  await i18n.setLocale('en');
  assert.equal(pick({ title_en: 'Hello', title_vi: 'Xin chào' }, 'title'), 'Hello');
});

function flatKeys(obj, prefix = '') {
  return Object.entries(obj).flatMap(([k, v]) => (v && typeof v === 'object' ? flatKeys(v, `${prefix}${k}.`) : [`${prefix}${k}`]));
}

test('en.json and vi.json have exactly the same keys and no empty strings', () => {
  const a = flatKeys(en).sort();
  const b = flatKeys(vi).sort();
  assert.deepEqual(a.filter((k) => !b.includes(k)), [], 'keys missing in vi.json');
  assert.deepEqual(b.filter((k) => !a.includes(k)), [], 'keys missing in en.json');
  const empty = (o) => flatKeys(o).filter((k) => !k.split('.').reduce((x, p) => x[p], o).trim());
  assert.deepEqual(empty(en), []);
  assert.deepEqual(empty(vi), []);
});

test('every translation key used in the frontend exists', () => {
  const files = [];
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).forEach((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : d.name.endsWith('.js') && files.push(`${dir}/${d.name}`)));
  walk(new URL('../public/js', import.meta.url).pathname);
  const keys = new Set(flatKeys(en));
  const missing = [];
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/\bt\(\s*'([a-z0-9_.]+)'/g)) if (!keys.has(m[1])) missing.push(`${f.split('/public/')[1]}: ${m[1]}`);
  }
  assert.deepEqual(missing, []);
  // Dynamic key families used with template strings.
  for (const k of ['release.released', 'news_cat.patch_notes', 'tickets.status_waiting_for_player', 'tickets.cat_purchase', 'account.status_deletion_requested',
    'roles.owner', 'admin.status.scheduled', 'admin.rstatus.needs_info', 'admin.verify.locked', 'admin.methods.creation_date', 'admin.stats.pending_recovery',
    'admin.m.help_categories', 'admin.f.download_links_android', 'platform.web', 'events.upcoming', 'errors.username_taken']) {
    assert.ok(keys.has(k), k);
  }
});

test('every API error code has a translated message', () => {
  const codes = new Set();
  for (const f of readdirSync(new URL('../src/server', import.meta.url))) {
    const src = readFileSync(new URL(`../src/server/${f}`, import.meta.url), 'utf8');
    for (const m of src.matchAll(/fail\(\d+,\s*'([a-z_]+)'/g)) codes.add(m[1]);
    for (const m of src.matchAll(/error:\s*'([a-z_]+)'/g)) codes.add(m[1]);
  }
  const missing = [...codes].filter((c) => !en.errors[c] || !vi.errors[c]);
  assert.deepEqual(missing, []);
});
