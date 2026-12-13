import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, client, registerUser, makeStaff } from './helpers.js';
import { readFileSync, readdirSync } from 'node:fs';

async function withGame() {
  const env = makeEnv();
  const admin = await makeStaff(env, 'admin');
  const g = await admin.c.post('admin/content/games', { title: 'Sky Realm', status: 'published', genres: 'RPG,Puzzle', platforms: 'ios,android' });
  assert.equal(g.status, 201);
  return { env, admin, gameId: g.data.id };
}

test('giftcodes: only published / due-scheduled codes are public', async () => {
  const { env, admin, gameId } = await withGame();
  const mk = (code, status, extra = {}) => admin.c.post('admin/content/giftcodes', { game_id: gameId, code, title_en: code, status, ...extra });
  assert.equal((await mk('PUBLIC1', 'published')).status, 201);
  await mk('DRAFT1', 'draft');
  await mk('HIDDEN1', 'hidden');
  await mk('ARCH1', 'archived');
  await mk('FUTURE1', 'scheduled', { publish_at: new Date(Date.now() + 86400000).toISOString() });
  await mk('PAST1', 'scheduled', { publish_at: new Date(Date.now() - 60000).toISOString() });
  const res = await client(env).get('giftcodes');
  assert.equal(res.status, 200);
  const codes = res.data.items.map((i) => i.code).sort();
  assert.deepEqual(codes, ['PAST1', 'PUBLIC1']);
  for (const path of ['home', `games/sky-realm`]) {
    const body = JSON.stringify((await client(env).get(path)).data);
    for (const secret of ['DRAFT1', 'HIDDEN1', 'ARCH1', 'FUTURE1']) assert.ok(!body.includes(secret), `${secret} leaked in ${path}`);
  }
});

test('giftcodes of unpublished games stay private', async () => {
  const { env, admin, gameId } = await withGame();
  await admin.c.post('admin/content/giftcodes', { game_id: gameId, code: 'SECRET9', title_en: 'x', status: 'published' });
  await admin.c.put(`admin/content/games/${gameId}`, { status: 'hidden' });
  assert.equal((await client(env).get('giftcodes')).data.items.length, 0);
});

test('giftcode validation and duplicate protection', async () => {
  const { admin, gameId } = await withGame();
  assert.equal((await admin.c.post('admin/content/giftcodes', { game_id: gameId, code: 'BAD CODE!', title_en: 'x' })).data.error, 'invalid_giftcode');
  assert.equal((await admin.c.post('admin/content/giftcodes', { code: 'NOGAME', title_en: 'x' })).data.error, 'field_required');
  await admin.c.post('admin/content/giftcodes', { game_id: gameId, code: 'DUPE1', title_en: 'x' });
  assert.equal((await admin.c.post('admin/content/giftcodes', { game_id: gameId, code: 'DUPE1', title_en: 'y' })).data.error, 'giftcode_duplicate');
  assert.equal((await admin.c.post('admin/content/giftcodes', { game_id: gameId, code: 'SCHED', title_en: 'y', status: 'scheduled' })).data.error, 'publish_at_required');
});

test('news scheduling and drafts are enforced server-side', async () => {
  const { env, admin } = await withGame();
  await admin.c.post('admin/content/news', { title_en: 'Live post', status: 'published' });
  await admin.c.post('admin/content/news', { title_en: 'Draft post', status: 'draft' });
  await admin.c.post('admin/content/news', { title_en: 'Later post', status: 'scheduled', publish_at: new Date(Date.now() + 3600e3).toISOString() });
  const list = await client(env).get('news');
  assert.deepEqual(list.data.items.map((n) => n.title_en), ['Live post']);
  assert.equal((await client(env).get('news/draft-post')).status, 404);
  assert.equal((await client(env).get('news/later-post')).status, 404);
  assert.equal((await client(env).get('news/live-post')).status, 200);
});

test('content RBAC: players, support and moderators cannot use the CMS', async () => {
  const { env } = await withGame();
  const player = await registerUser(env);
  const support = await makeStaff(env, 'support');
  const mod = await makeStaff(env, 'moderator');
  for (const c of [player.c, support.c, mod.c]) {
    assert.equal((await c.post('admin/content/giftcodes', { game_id: 1, code: 'X1', title_en: 'x' })).status, 403);
    assert.equal((await c.get('admin/content/giftcodes')).status, 403);
  }
  assert.equal((await client(env).get('admin/content/giftcodes')).status, 401);
});

test('admin actions are audit-logged without secrets', async () => {
  const { env, admin, gameId } = await withGame();
  await admin.c.post('admin/content/giftcodes', { game_id: gameId, code: 'LOGME1', title_en: 'x', status: 'published' });
  const logs = (await admin.c.get('admin/audit')).data.items;
  assert.ok(logs.some((l) => l.action === 'giftcodes.create'));
  assert.ok(!JSON.stringify(logs).includes('LOGME1'));
});

test('games directory search/filter/pagination', async () => {
  const { env, admin } = await withGame();
  await admin.c.post('admin/content/games', { title: 'Hidden One', status: 'draft' });
  await admin.c.post('admin/content/games', { title: 'Ocean Tactics', status: 'published', genres: 'Strategy', platforms: 'pc' });
  const all = (await client(env).get('games')).data;
  assert.equal(all.total, 2);
  assert.deepEqual(all.genres, ['Puzzle', 'RPG', 'Strategy']);
  assert.equal((await client(env).get('games?genre=rpg')).data.items[0].title, 'Sky Realm');
  assert.equal((await client(env).get('games?platform=pc')).data.items[0].title, 'Ocean Tactics');
  assert.equal((await client(env).get('games?q=ocean')).data.total, 1);
  assert.equal((await client(env).get('games?per=1&page=2')).data.items.length, 1);
  assert.equal((await client(env).get('games/hidden-one')).status, 404);
});

test('URL fields only accept https or same-site paths', async () => {
  const { admin } = await withGame();
  assert.equal((await admin.c.post('admin/content/games', { title: 'X', banner_url: 'javascript:alert(1)' })).data.error, 'invalid_url');
  assert.equal((await admin.c.post('admin/content/games', { title: 'Y', banner_url: 'http://insecure.example/a.png' })).data.error, 'invalid_url');
  assert.equal((await admin.c.post('admin/content/games', { title: 'Z', banner_url: '/assets/z.png' })).status, 201);
});

test('migrations apply cleanly and create every required table', async () => {
  const env = makeEnv();
  const names = (await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()).results.map((r) => r.name);
  for (const t of ['users', 'uid_reservations', 'sessions', 'secondary_passwords', 'recovery_requests', 'recovery_codes', 'staff_roles',
    'games', 'news', 'events', 'giftcodes', 'help_categories', 'help_articles', 'support_tickets', 'support_messages', 'audit_logs', 'site_settings']) {
    assert.ok(names.includes(t), `missing table ${t}`);
  }
  const files = readdirSync(new URL('../migrations/', import.meta.url)).filter((f) => f.endsWith('.sql') && /^\d{4}_/.test(f));
  for (const f of files) {
    const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8');
    assert.ok(!/\bDROP\s+TABLE\b/i.test(sql), `${f} must not drop tables`);
  }
});
