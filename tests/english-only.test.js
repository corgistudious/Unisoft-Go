// V6: the portal is English-only. These checks scan the shipped source so a stray language switcher,
// Vietnamese string or untranslated key fails the build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { t, pick, setStrings, formatDate } from '../public/js/i18n.js';

const en = JSON.parse(readFileSync(new URL('../src/locales/en.json', import.meta.url), 'utf8'));
const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
function walk(rel, ext, out = []) {
  for (const d of readdirSync(new URL(`../${rel}`, import.meta.url), { withFileTypes: true })) {
    if (d.isDirectory()) walk(`${rel}/${d.name}`, ext, out);
    else if (ext.some((e) => d.name.endsWith(e))) out.push(`${rel}/${d.name}`);
  }
  return out;
}
function flatKeys(obj, prefix = '') {
  return Object.entries(obj).flatMap(([k, v]) => (v && typeof v === 'object' ? flatKeys(v, `${prefix}${k}.`) : [`${prefix}${k}`]));
}
const FRONTEND = [...walk('public', ['.js', '.html', '.css', '.webmanifest']), 'src/locales/en.json'];
// Letters that only occur in Vietnamese (đ, ơ, ư, ă and tone-marked vowels).
const VIETNAMESE = /[đĐơƠưƯăĂạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/;

test('only an English string table ships', () => {
  assert.deepEqual(readdirSync(new URL('../src/locales', import.meta.url)), ['en.json']);
  const empty = flatKeys(en).filter((k) => !k.split('.').reduce((x, p) => x[p], en).trim());
  assert.deepEqual(empty, []);
});

test('<html lang="en"> and no language selector or language preference logic', () => {
  assert.match(read('public/index.html'), /<html lang="en"/);
  for (const f of FRONTEND) {
    const src = read(f);
    for (const bad of ['lang-switch', 'data-lang', 'usg.lang', 'setLocale', 'LOCALES', "'vi'", 'vi-VN', 'hreflang']) {
      assert.ok(!src.includes(bad), `${f} contains ${bad}`);
    }
  }
});

test('no Vietnamese text in the website, admin panel, legal pages or API messages', () => {
  const files = [...FRONTEND, ...walk('src/server', ['.js'])];
  const hits = files.filter((f) => VIETNAMESE.test(read(f)));
  assert.deepEqual(hits, []);
});

test('admin forms and CMS whitelist no longer accept *_vi fields', async () => {
  assert.ok(!/_vi\b/.test(read('public/js/pages/admin.js')));
  const { ENTITIES } = await import('../src/server/content.js');
  for (const [name, ent] of Object.entries(ENTITIES)) {
    assert.deepEqual(Object.keys(ent.fields).filter((k) => k.endsWith('_vi')), [], name);
  }
});

test('strings, content fields and dates are English', () => {
  setStrings(en);
  assert.equal(t('nav.home'), 'Home');
  assert.equal(pick({ title_en: 'Hello', title_vi: 'Xin chào' }, 'title'), 'Hello');
  assert.equal(formatDate('2026-12-10T12:00:00Z'), 'Dec 10, 2026');
});

test('every translation key used in the frontend exists', () => {
  const keys = new Set(flatKeys(en));
  const missing = [];
  for (const f of walk('public/js', ['.js'])) {
    for (const m of read(f).matchAll(/\bt\(\s*'([a-z0-9_.]+)'/g)) if (!keys.has(m[1])) missing.push(`${f}: ${m[1]}`);
  }
  assert.deepEqual(missing, []);
  // Dynamic key families used with template strings.
  for (const k of ['release.released', 'news_cat.patch_notes', 'tickets.status_waiting_for_player', 'tickets.cat_purchase', 'account.status_deletion_requested',
    'roles.owner', 'admin.status.scheduled', 'admin.rstatus.needs_info', 'admin.verify.locked', 'admin.methods.creation_date', 'admin.stats.pending_recovery',
    'admin.m.help_categories', 'admin.f.download_links_android', 'platform.web', 'events.upcoming', 'errors.username_taken',
    'event_type.seasonal', 'admin.f.event_type', 'admin.f.social_youtube', 'admin.f.featured']) {
    assert.ok(keys.has(k), k);
  }
});

test('every API error code has an English message', () => {
  const codes = new Set();
  for (const f of walk('src/server', ['.js'])) {
    const src = read(f);
    for (const m of src.matchAll(/fail\(\d+,\s*'([a-z_]+)'/g)) codes.add(m[1]);
    for (const m of src.matchAll(/error:\s*'([a-z_]+)'/g)) codes.add(m[1]);
  }
  assert.deepEqual([...codes].filter((c) => !en.errors[c]), []);
});
