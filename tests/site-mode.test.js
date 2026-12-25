import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, makeStaff } from './helpers.js';
import { handleApi, siteMode } from '../src/server/api.js';

const call = (env, host, method, path, body, cookie) => handleApi(new Request(`https://${host}/api/${path}`, {
  method,
  headers: { origin: `https://${host}`, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
  body: method === 'GET' ? undefined : JSON.stringify(body || {}),
}), env);

test('site mode is decided by hostname, with an explicit override', () => {
  const m = (h, env) => siteMode(new URL(`https://${h}/`), env);
  assert.equal(m('unisoftgo.com'), 'public');
  assert.equal(m('www.unisoftgo.com'), 'public');
  assert.equal(m('admin.unisoftgo.com'), 'admin');
  assert.equal(m('unisoftgo-admin.pages.dev'), 'admin');
  assert.equal(m('abc123.unisoftgo-admin.pages.dev'), 'admin');
  assert.equal(m('unisoftgo.pages.dev'), 'public');
  assert.equal(m('evil-admin.example.com'), 'public');
  assert.equal(m('panel.example.com', { ADMIN_URL: 'https://panel.example.com' }), 'admin');
  assert.equal(m('unisoftgo.com', { SITE_MODE: 'all' }), 'all');
  assert.equal(m('unisoftgo.com', { SITE_MODE: 'bogus' }), 'public');
});

test('public domain never serves admin endpoints (even to an Owner)', async () => {
  const env = makeEnv();
  const owner = await makeStaff(env, 'owner');
  delete env.SITE_MODE;
  for (const [method, path] of [['GET', 'admin/dashboard'], ['GET', 'admin/content/giftcodes'], ['POST', 'admin/bootstrap'], ['GET', 'admin/users']]) {
    const r = await call(env, 'unisoftgo.com', method, path, {}, owner.c.cookie);
    assert.equal(r.status, 404, `${method} ${path}`);
  }
  assert.equal((await call(env, 'unisoftgo.com', 'GET', 'giftcodes')).status, 200);
});

test('admin domain only exposes sign-in + admin endpoints, sharing the same database', async () => {
  const env = makeEnv();
  const owner = await makeStaff(env, 'owner');
  delete env.SITE_MODE;
  const A = 'admin.unisoftgo.com';
  assert.equal((await call(env, A, 'POST', 'auth/register', { username: 'x' })).status, 404);
  assert.equal((await call(env, A, 'POST', 'recovery/request', {})).status, 404);
  assert.equal((await call(env, A, 'GET', 'giftcodes')).status, 404);
  const settings = await (await call(env, A, 'GET', 'settings')).json();
  assert.equal(settings.site.mode, 'admin');
  assert.equal(settings.site.public_url, 'https://unisoftgo.com');
  // Staff signs in on the admin domain and publishes; the public domain sees it immediately.
  const login = await call(env, A, 'POST', 'auth/login', { username: owner.username, password: owner.password });
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const g = await (await call(env, A, 'POST', 'admin/content/games', { title: 'Shared Game', status: 'published' }, cookie)).json();
  assert.equal((await call(env, A, 'POST', 'admin/content/giftcodes', { game_id: g.id, code: 'SYNC1', title_en: 'Sync', status: 'published' }, cookie)).status, 201);
  const pub = await (await call(env, 'unisoftgo.com', 'GET', 'giftcodes')).json();
  assert.deepEqual(pub.items.map((i) => i.code), ['SYNC1']);
});

test('public domain has no sign-in at all; it is a plain information website', async () => {
  const env = makeEnv();
  const owner = await makeStaff(env, 'owner');
  delete env.SITE_MODE;
  const P = 'unisoftgo.com';
  for (const [method, path] of [['POST', 'auth/login'], ['GET', 'auth/me'], ['POST', 'auth/logout'], ['POST', 'auth/register'], ['GET', 'tickets'], ['POST', 'recovery/request']]) {
    const r = await call(env, P, method, path, { username: owner.username, password: owner.password });
    assert.equal(r.status, 404, `${method} ${path}`);
  }
  for (const path of ['home', 'settings', 'games', 'news', 'events', 'giftcodes', 'help']) {
    assert.equal((await call(env, P, 'GET', path)).status, 200, path);
  }
});
