// Website: English by default with a VI / EN switch. Admin panel: Vietnamese by default.
// These checks scan the shipped source so a missing translation or a stray account link fails the build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { t, pick, setStrings, formatDate, resolveLocale } from '../public/js/i18n.js';
import { LEGAL, legalDoc } from '../public/js/legal.js';

const en = JSON.parse(readFileSync(new URL('../src/locales/en.json', import.meta.url), 'utf8'));
const vi = JSON.parse(readFileSync(new URL('../src/locales/vi.json', import.meta.url), 'utf8'));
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
const get = (obj, k) => k.split('.').reduce((x, p) => x?.[p], obj);
const VIETNAMESE = /[đĐơƠưƯăĂạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/;

test('exactly two string tables ship (vi, en) with the same keys and no empty values', () => {
  assert.deepEqual(readdirSync(new URL('../src/locales', import.meta.url)).sort(), ['en.json', 'vi.json']);
  assert.deepEqual(flatKeys(vi).sort(), flatKeys(en).sort());
  for (const [name, d] of [['en', en], ['vi', vi]]) {
    assert.deepEqual(flatKeys(d).filter((k) => !String(get(d, k)).trim()), [], name);
  }
  // English table is English (the language's own name "Tiếng Việt" on the tab is the one exception).
  const enText = flatKeys(en).filter((k) => k !== 'admin.lang_vi').map((k) => get(en, k)).join('\n');
  assert.ok(!VIETNAMESE.test(enText), 'en.json must not contain Vietnamese');
  assert.ok(VIETNAMESE.test(vi.nav.home) && VIETNAMESE.test(vi.admin.m.settings), 'vi.json is Vietnamese');
});

test('placeholders match between languages', () => {
  const vars = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
  const bad = flatKeys(en).filter((k) => vars(get(en, k)) !== vars(get(vi, k)));
  assert.deepEqual(bad, []);
});

test('locale resolution, content fallback and date formats', () => {
  assert.equal(resolveLocale('vi'), 'vi');
  assert.equal(resolveLocale('fr'), 'en');
  assert.equal(resolveLocale(null), 'en');
  assert.equal(resolveLocale(null, 'vi'), 'vi');
  assert.equal(resolveLocale('<script>', 'vi'), 'vi');
  setStrings(en, 'en');
  assert.equal(t('nav.home'), 'Home');
  assert.equal(pick({ title_en: 'Hello', title_vi: 'Xin chào' }, 'title'), 'Hello');
  assert.equal(pick({ title_en: '', title_vi: 'Xin chào' }, 'title'), 'Xin chào', 'falls back to Vietnamese');
  assert.equal(formatDate('2026-12-10T12:00:00Z'), 'Dec 10, 2026');
  setStrings(vi, 'vi', en);
  assert.equal(t('nav.home'), 'Trang chủ');
  assert.equal(pick({ title_en: 'Hello', title_vi: 'Xin chào' }, 'title'), 'Xin chào');
  assert.equal(pick({ title_en: 'Hello', title_vi: ' ' }, 'title'), 'Hello', 'falls back to English');
  assert.match(formatDate('2026-12-10T12:00:00Z'), /2026/);
  setStrings(en, 'en');
});

test('website defaults to English, admin panel to Vietnamese, both with a VI/EN switch', () => {
  assert.match(read('public/index.html'), /<html lang="en"/);
  const app = read('public/js/app.js');
  assert.match(app, /resolveLocale\(saved, usesAdminLang\(\) \? 'vi' : 'en'\)/);
  assert.ok(app.includes("'usg.admin_lang'") && app.includes("'usg.lang'"), 'separate saved choice for site and panel');
  // The switch is rendered in the public header, the drawer and the admin header.
  assert.ok((app.match(/\$\{langSwitch\(\)\}/g) || []).length >= 3);
  assert.ok(app.includes('data-lang="${l}"') && app.includes('aria-pressed'));
});

test('every translation key used in the frontend exists in both languages', () => {
  const keys = new Set(flatKeys(en));
  const missing = [];
  for (const f of walk('public/js', ['.js'])) {
    for (const m of read(f).matchAll(/\bt\(\s*'([a-z0-9_.]+)'/g)) if (!keys.has(m[1])) missing.push(`${f}: ${m[1]}`);
  }
  assert.deepEqual(missing, []);
  // Dynamic key families used with template strings.
  for (const k of ['release.released', 'news_cat.patch_notes', 'roles.owner', 'admin.status.scheduled', 'admin.m.help_categories', 'admin.m.me',
    'admin.f.download_links_android', 'admin.f.summary', 'admin.f.how_to', 'admin.f.name', 'admin.one.giftcodes', 'admin.quick.news', 'admin.section.i18n',
    'admin.hint_bool.is_faq', 'admin.hint_dt.publish_at', 'admin.hint_img.banner_url', 'admin.lang_vi', 'admin.lang_en', 'admin.role_help.support',
    'admin.stats.news_drafts', 'platform.web', 'events.upcoming', 'errors.username_taken', 'event_type.seasonal', 'admin.f.social_youtube']) {
    assert.ok(keys.has(k), k);
  }
});

test('every API error code has a message in both languages', () => {
  const codes = new Set();
  for (const f of walk('src/server', ['.js'])) {
    const src = read(f);
    for (const m of src.matchAll(/fail\(\d+,\s*'([a-z_]+)'/g)) codes.add(m[1]);
    for (const m of src.matchAll(/error:\s*'([a-z_]+)'/g)) codes.add(m[1]);
  }
  assert.deepEqual([...codes].filter((c) => !en.errors[c] || !vi.errors[c]), []);
});

test('legal pages exist in both languages and never mention accounts, sign-up or tickets', () => {
  for (const key of ['about', 'contact', 'privacy', 'terms', 'data-deletion']) {
    for (const l of ['en', 'vi']) {
      const d = LEGAL[key][l];
      assert.ok(d?.title && d.sections.length, `${key}.${l}`);
      assert.equal(d.sections.length, LEGAL[key].en.sections.length, `${key}.${l} section count`);
    }
    const text = JSON.stringify(LEGAL[key].en).toLowerCase();
    for (const bad of ['website account', 'support ticket', 'sign in to', 'forgot password', 'secondary security', 'recovery request']) {
      assert.ok(!text.includes(bad), `${key} mentions “${bad}”`);
    }
  }
  assert.equal(legalDoc('about', 'fr').title, 'About UniSoftGo');
  assert.equal(legalDoc('about', 'vi').title, 'Về UniSoftGo');
});

test('the public website has no account, sign-up, ticket or recovery pages or links', () => {
  const files = ['public/js/app.js', 'public/js/pages/public.js', 'public/js/legal.js', 'public/index.html', 'public/sitemap.xml'];
  for (const f of files) {
    const src = read(f);
    for (const bad of ['/register', '/account', '/forgot-password', '/recover', 'tickets/new', 'auth/register']) {
      assert.ok(!src.includes(bad), `${f} contains ${bad}`);
    }
  }
  assert.ok(!readdirSync(new URL('../public/js/pages', import.meta.url)).includes('account.js'));
  for (const bad of ['register', 'account', 'tickets', 'recovery', 'security']) assert.equal(en[bad], undefined, `en.${bad}`);
});
