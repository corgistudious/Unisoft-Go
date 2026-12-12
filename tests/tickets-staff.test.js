import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, client, registerUser, makeStaff } from './helpers.js';

const newTicket = (c, extra = {}) => c.post('tickets', { category: 'bug', subject: 'Game crashes', description: 'It crashes on the loading screen.', ...extra });

test('players see only their own tickets', async () => {
  const env = makeEnv();
  const a = await registerUser(env);
  const b = await registerUser(env);
  const t = await newTicket(a.c, { ingame_uid: '123456' });
  assert.equal(t.status, 201);
  assert.match(t.data.ref, /^T-[A-Z2-9]{6}$/);
  assert.equal((await a.c.get(`tickets/${t.data.ref}`)).status, 200);
  assert.equal((await b.c.get(`tickets/${t.data.ref}`)).status, 404);
  assert.equal((await b.c.post(`tickets/${t.data.ref}/messages`, { body: 'hi' })).status, 404);
  assert.equal((await b.c.post(`tickets/${t.data.ref}/close`)).status, 404);
  assert.equal((await b.c.get('tickets')).data.items.length, 0);
  assert.equal((await client(env).get('tickets')).status, 401);
  assert.equal((await client(env).post('tickets', {})).status, 401);
});

test('ticket lifecycle with staff reply and statuses', async () => {
  const env = makeEnv();
  const p = await registerUser(env);
  const support = await makeStaff(env, 'support');
  const { data } = await newTicket(p.c);
  assert.equal((await support.c.post(`admin/tickets/${data.ref}`, { reply: 'Please send a screenshot.', status: 'waiting_for_player', assign: 'me' })).status, 200);
  let view = (await p.c.get(`tickets/${data.ref}`)).data;
  assert.equal(view.ticket.status, 'waiting_for_player');
  assert.equal(view.messages[1].author, 'UniSoftGo Support');
  await p.c.post(`tickets/${data.ref}/messages`, { body: 'Here it is.' });
  view = (await p.c.get(`tickets/${data.ref}`)).data;
  assert.equal(view.ticket.status, 'in_review');
  assert.equal((await support.c.post(`admin/tickets/${data.ref}`, { status: 'bogus' })).status, 400);
  await p.c.post(`tickets/${data.ref}/close`);
  assert.equal((await p.c.post(`tickets/${data.ref}/messages`, { body: 'again' })).data.error, 'ticket_closed');
});

test('support staff cannot read tickets assigned to someone else; admin can', async () => {
  const env = makeEnv();
  const p = await registerUser(env);
  const s1 = await makeStaff(env, 'support');
  const s2 = await makeStaff(env, 'support');
  const admin = await makeStaff(env, 'admin');
  const { data } = await newTicket(p.c);
  await s1.c.post(`admin/tickets/${data.ref}`, { assign: 'me' });
  assert.equal((await s2.c.get(`admin/tickets/${data.ref}`)).status, 404);
  assert.equal((await s2.c.get('admin/tickets')).data.items.length, 0);
  assert.equal((await admin.c.get(`admin/tickets/${data.ref}`)).status, 200);
  assert.equal((await p.c.get('admin/tickets')).status, 403);
});

test('staff RBAC: role hierarchy and owner protection', async () => {
  const env = makeEnv();
  const owner = await makeStaff(env, 'owner');
  const admin = await makeStaff(env, 'admin');
  const target = await registerUser(env);
  // Admin may grant support/moderator but not admin.
  assert.equal((await admin.c.post(`admin/staff/${target.user.uid}`, { role: 'support' })).status, 200);
  assert.equal((await admin.c.post(`admin/staff/${target.user.uid}`, { role: 'admin' })).status, 403);
  // Nobody can grant 'owner' through the API, and an admin cannot touch the owner.
  assert.equal((await owner.c.post(`admin/staff/${target.user.uid}`, { role: 'owner' })).status, 400);
  assert.equal((await admin.c.post(`admin/staff/${owner.user.uid}`, { role: 'none' })).status, 403);
  assert.equal((await admin.c.post(`admin/users/${owner.user.uid}/status`, { status: 'suspended' })).status, 403);
  // Owner can promote to admin.
  assert.equal((await owner.c.post(`admin/staff/${target.user.uid}`, { role: 'admin' })).status, 200);
  // Admin cannot demote a peer admin.
  assert.equal((await admin.c.post(`admin/staff/${target.user.uid}`, { role: 'none' })).status, 403);
  // Settings are Owner-only.
  assert.equal((await admin.c.put('admin/settings', { company_name: 'X' })).status, 403);
  assert.equal((await owner.c.put('admin/settings', { fanpage_url: 'https://evil.example/page' })).data.error, 'invalid_url');
  assert.equal((await owner.c.put('admin/settings', { fanpage_url: 'https://www.facebook.com/unisoftgo' })).status, 200);
});

test('owner bootstrap works once, requires the secret', async () => {
  const env = makeEnv();
  const u = await registerUser(env);
  const v = await registerUser(env);
  assert.equal((await u.c.post('admin/bootstrap', { token: 'wrong' })).status, 403);
  assert.equal((await u.c.post('admin/bootstrap', { token: env.OWNER_BOOTSTRAP_TOKEN })).status, 200);
  assert.equal((await v.c.post('admin/bootstrap', { token: env.OWNER_BOOTSTRAP_TOKEN })).data.error, 'owner_exists');
  const envNoSecret = makeEnv({ OWNER_BOOTSTRAP_TOKEN: '' });
  const w = await registerUser(envNoSecret);
  assert.equal((await w.c.post('admin/bootstrap', { token: '' })).status, 404);
});

test('dashboard shows real counts', async () => {
  const env = makeEnv();
  const admin = await makeStaff(env, 'admin');
  await registerUser(env);
  const s = (await admin.c.get('admin/dashboard')).data.stats;
  assert.equal(s.users, 2);
  assert.equal(s.games, 0);
  assert.equal(s.open_tickets, 0);
});

test('account deletion request, admin deletion and UID tombstone', async () => {
  const env = makeEnv();
  const admin = await makeStaff(env, 'admin');
  const p = await registerUser(env);
  assert.equal((await p.c.post('account/deletion')).status, 200);
  assert.equal((await admin.c.get('admin/users?status=deletion_requested')).data.items[0].uid, p.user.uid);
  assert.equal((await admin.c.del(`admin/users/${p.user.uid}`)).status, 200);
  const r = await env.DB.prepare('SELECT released_at FROM uid_reservations WHERE uid = ?').bind(p.user.uid).first();
  assert.ok(r.released_at);
  assert.equal((await p.c.get('auth/me')).data.user, null);
});
