import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { makeEnv, client, makeStaff } from './helpers.js';

const en = JSON.parse(readFileSync(new URL('../src/locales/en.json', import.meta.url), 'utf8'));

test('migration 0003 is additive and adds featured news, event types, help sections and social settings', async () => {
  const sql = readFileSync(new URL('../migrations/0003_english_only_v6.sql', import.meta.url), 'utf8');
  assert.ok(!/\b(DROP|DELETE\s+FROM|TRUNCATE)\b/i.test(sql));
  for (const f of readdirSync(new URL('../migrations/', import.meta.url))) {
    assert.ok(!/\bDROP\s+(TABLE|COLUMN)\b/i.test(readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8')), f);
  }
  const env = makeEnv();
  const cols = async (t) => (await env.DB.prepare(`PRAGMA table_info(${t})`).all()).results.map((r) => r.name);
  assert.ok((await cols('news')).includes('featured'));
  assert.ok((await cols('events')).includes('event_type'));
  const cats = (await client(env).get('help')).data.categories.map((c) => c.slug);
  for (const slug of ['faq', 'account', 'technical', 'bugs', 'game-help', 'purchases', 'maintenance', 'known-issues']) assert.ok(cats.includes(slug), slug);
  const s = (await client(env).get('settings')).data.settings;
  assert.ok('social_youtube' in s);
  // 0004: the website is bilingual again, so the Vietnamese notice is public.
  assert.ok('maintenance_notice_vi' in s);
});

test('news: featured first, bilingual search, and a title in at least one language', async () => {
  const env = makeEnv();
  const admin = await makeStaff(env, 'admin');
  const past = new Date(Date.now() - 3600e3).toISOString();
  await admin.c.post('admin/content/news', { title_en: 'Server maintenance window', status: 'published', category: 'maintenance', publish_at: past });
  await admin.c.post('admin/content/news', { title_en: 'Version 2.0 patch notes', title_vi: 'Ghi chú bản cập nhật 2.0', status: 'published', category: 'patch_notes', featured: true, publish_at: new Date(Date.now() - 7200e3).toISOString() });
  await admin.c.post('admin/content/news', { title_en: 'Draft patch', status: 'draft' });
  const list = (await client(env).get('news')).data.items;
  assert.equal(list.length, 2);
  assert.equal(list[0].title_en, 'Version 2.0 patch notes');
  assert.equal(list[0].title_vi, 'Ghi chú bản cập nhật 2.0');
  assert.equal(list[0].featured, 1);
  assert.deepEqual((await client(env).get('news?q=patch')).data.items.map((n) => n.title_en), ['Version 2.0 patch notes']);
  assert.deepEqual((await client(env).get(`news?q=${encodeURIComponent('cập nhật')}`)).data.items.map((n) => n.title_en), ['Version 2.0 patch notes']);
  assert.equal((await client(env).get('news?featured=1')).data.items.length, 1);
  // Vietnamese-only post: accepted, slug made from the Vietnamese title, readable publicly.
  const vOnly = await admin.c.post('admin/content/news', { title_vi: 'Sự kiện Giáng sinh', status: 'published' });
  assert.equal(vOnly.status, 201);
  const item = (await admin.c.get(`admin/content/news/${vOnly.data.id}`)).data.item;
  assert.equal(item.slug, 'su-kien-giang-sinh');
  assert.equal(item.title_en, '');
  assert.equal((await client(env).get('news/su-kien-giang-sinh')).data.item.title_vi, 'Sự kiện Giáng sinh');
  // No title in either language is rejected.
  const none = await admin.c.post('admin/content/news', { summary_vi: 'x', status: 'draft' });
  assert.equal(none.status, 400);
  assert.equal(none.data.field, 'title_vi');
  // Clearing both titles on update is rejected too.
  assert.equal((await admin.c.put(`admin/content/news/${vOnly.data.id}`, { title_vi: '' })).status, 400);
});

test('events: type is validated, filterable and shown', async () => {
  const env = makeEnv();
  const admin = await makeStaff(env, 'admin');
  const start = new Date(Date.now() - 3600e3).toISOString();
  const end = new Date(Date.now() + 86400e3).toISOString();
  assert.equal((await admin.c.post('admin/content/events', { title_en: 'Winter Festival', event_type: 'seasonal', status: 'published', starts_at: start, ends_at: end })).status, 201);
  assert.equal((await admin.c.post('admin/content/events', { title_en: 'Launch week', status: 'published', starts_at: start, ends_at: end })).status, 201);
  assert.equal((await admin.c.post('admin/content/events', { title_en: 'Bad', event_type: 'giveaway' })).status, 400);
  const all = (await client(env).get('events?when=current')).data.items;
  assert.equal(all.length, 2);
  assert.equal(all.find((e) => e.title_en === 'Launch week').event_type, 'publisher');
  const seasonal = (await client(env).get('events?when=current&type=seasonal')).data.items;
  assert.deepEqual(seasonal.map((e) => e.title_en), ['Winter Festival']);
  assert.equal((await client(env).get('events?type=bogus')).status, 400);
});

test('social links: Owner only, https on the platform domain only', async () => {
  const env = makeEnv();
  const owner = await makeStaff(env, 'owner');
  const admin = await makeStaff(env, 'admin');
  assert.equal((await admin.c.put('admin/settings', { social_youtube: 'https://www.youtube.com/@unisoftgo' })).status, 403);
  for (const [k, bad] of [['social_youtube', 'https://youtube.com.evil.example/x'], ['social_x', 'http://x.com/unisoftgo'], ['social_discord', 'javascript:alert(1)'], ['social_instagram', 'https://bit.ly/abc']]) {
    assert.equal((await owner.c.put('admin/settings', { [k]: bad })).data.error, 'invalid_url', `${k} ${bad}`);
  }
  assert.equal((await owner.c.put('admin/settings', { social_youtube: 'https://www.youtube.com/@unisoftgo', social_discord: 'https://discord.gg/abc' })).status, 200);
  const s = (await client(env).get('settings')).data.settings;
  assert.equal(s.social_youtube, 'https://www.youtube.com/@unisoftgo');
  assert.equal(s.social_discord, 'https://discord.gg/abc');
  // Unknown keys are ignored.
  await owner.c.put('admin/settings', { evil_key: 'x' });
  assert.ok(!('evil_key' in (await client(env).get('settings')).data.settings));
});

test('footer: official copy is exact and the footer links to legal, contact, help and support', () => {
  assert.equal(en.footer.about_title, 'About UniSoftGo');
  assert.equal(en.footer.about_text, 'UniSoftGo is a game publisher based in the United States 🇺🇸. We believe games are a simple way to bring people joy, help them relax, and create memorable moments. Our goal is to share enjoyable gaming experiences with players around the world.');
  assert.equal(en.footer.play_title, 'Play Responsibly');
  assert.equal(en.footer.play_text, 'Games are meant to be enjoyed, but taking care of yourself matters just as much. We encourage everyone to play in moderation, take regular breaks, and make time for the things that matter outside the game.');
  assert.equal(en.footer.copyright, '© 2026 UniSoftGo. All rights reserved.');
  const app = readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8');
  const footer = app.slice(app.indexOf('function footer()'), app.indexOf('function drawer()'));
  for (const s of ["'/privacy'", "'/terms'", "'/contact'", "'/help'", "'/support'", 'footer.about_text', 'footer.play_text', 'footer.copyright', 'LOGO()']) {
    assert.ok(footer.includes(s), `footer missing ${s}`);
  }
  // The logo comes before the two descriptive sections.
  assert.ok(footer.indexOf('LOGO()') < footer.indexOf('footer.about_text'));
  assert.ok(footer.indexOf('footer.about_text') < footer.indexOf('footer.play_text'));
});
