import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, client, createAccount, makeStaff } from './helpers.js';

const newStaff = { display_name: 'New Editor', username: 'neweditor', password: 'Editor2026pw', role: 'moderator' };

test('staff RBAC: role hierarchy and owner protection', async () => {
  const env = makeEnv();
  const owner = await makeStaff(env, 'owner');
  const admin = await makeStaff(env, 'admin');
  const target = await createAccount(env, null); // former staff member without a role
  // Admin may grant support/moderator but not admin.
  assert.equal((await admin.c.post(`admin/staff/${target.user.uid}`, { role: 'support' })).status, 200);
  assert.equal((await admin.c.post(`admin/staff/${target.user.uid}`, { role: 'admin' })).status, 403);
  // Nobody can grant 'owner' through the API, and an admin cannot touch the owner.
  assert.equal((await owner.c.post(`admin/staff/${target.user.uid}`, { role: 'owner' })).status, 400);
  assert.equal((await admin.c.post(`admin/staff/${owner.user.uid}`, { role: 'none' })).status, 403);
  assert.equal((await admin.c.post(`admin/staff/${owner.user.uid}/password`, { password: 'Takeover2026x' })).status, 403);
  // Owner can promote to admin.
  assert.equal((await owner.c.post(`admin/staff/${target.user.uid}`, { role: 'admin' })).status, 200);
  // Admin cannot demote a peer admin.
  assert.equal((await admin.c.post(`admin/staff/${target.user.uid}`, { role: 'none' })).status, 403);
  // Settings are Owner-only.
  assert.equal((await admin.c.put('admin/settings', { company_name: 'X' })).status, 403);
  assert.equal((await owner.c.put('admin/settings', { fanpage_url: 'https://evil.example/page' })).data.error, 'invalid_url');
  assert.equal((await owner.c.put('admin/settings', { fanpage_url: 'https://www.facebook.com/unisoftgo' })).status, 200);
});

test('Owner creates staff accounts; Admin only lower roles; lower roles cannot', async () => {
  const env = makeEnv();
  const owner = await makeStaff(env, 'owner');
  const admin = await makeStaff(env, 'admin');
  const mod = await makeStaff(env, 'moderator');
  assert.equal((await mod.c.post('admin/staff', newStaff)).status, 403);
  assert.equal((await admin.c.post('admin/staff', { ...newStaff, role: 'admin' })).status, 403);
  assert.equal((await owner.c.post('admin/staff', { ...newStaff, role: 'owner' })).status, 400);
  assert.equal((await owner.c.post('admin/staff', { ...newStaff, password: 'short1' })).data.error, 'password_too_short');
  const ok = await owner.c.post('admin/staff', newStaff);
  assert.equal(ok.status, 201);
  assert.match(ok.data.uid, /^[A-Z0-9]{5}$/);
  assert.equal((await owner.c.post('admin/staff', newStaff)).data.error, 'username_taken');
  // The new account can sign in and has exactly the granted role.
  const c = client(env);
  const login = await c.post('auth/login', { username: 'NewEditor', password: newStaff.password });
  assert.equal(login.status, 200);
  assert.equal(login.data.user.role, 'moderator');
  const row = await env.DB.prepare('SELECT password_hash FROM users WHERE username_norm = ?').bind('neweditor').first();
  assert.ok(row.password_hash.startsWith('pbkdf2_sha256$') && !row.password_hash.includes(newStaff.password));
  // Creating staff needs a recent password confirmation.
  await env.DB.prepare('UPDATE sessions SET reauth_at = NULL').run();
  assert.equal((await owner.c.post('admin/staff', { ...newStaff, username: 'another1' })).data.error, 'reauth_required');
  const log = await env.DB.prepare("SELECT detail FROM audit_logs WHERE action = 'staff.created'").first();
  assert.equal(log.detail, 'moderator');
});

test('Owner/Admin can reset a lower staff password; the user is signed out', async () => {
  const env = makeEnv();
  const owner = await makeStaff(env, 'owner');
  const sup = await makeStaff(env, 'support');
  assert.ok((await sup.c.get('auth/me')).data.user);
  assert.equal((await owner.c.post(`admin/staff/${sup.user.uid}/password`, { password: 'Temporary2026x' })).status, 200);
  assert.equal((await sup.c.get('auth/me')).data.user, null);
  assert.equal((await client(env).post('auth/login', { username: sup.username, password: sup.password })).status, 401);
  assert.equal((await client(env).post('auth/login', { username: sup.username, password: 'Temporary2026x' })).status, 200);
  assert.equal((await owner.c.post(`admin/staff/${owner.user.uid}/password`, { password: 'Temporary2026x' })).data.error, 'cannot_modify_self');
});

test('first Owner setup: needs the secret, creates the account once, signs it in', async () => {
  const env = makeEnv();
  const c = client(env);
  const body = { display_name: 'Site Owner', username: 'siteowner', password: 'OwnerPass2026', confirm_password: 'OwnerPass2026' };
  assert.equal((await c.post('admin/bootstrap', { ...body, token: 'wrong' })).status, 403);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first()).n, 0);
  const ok = await c.post('admin/bootstrap', { ...body, token: env.OWNER_BOOTSTRAP_TOKEN });
  assert.equal(ok.status, 201);
  assert.equal(ok.data.user.role, 'owner');
  assert.equal((await c.get('auth/me')).data.user.role, 'owner');
  const again = await client(env).post('admin/bootstrap', { ...body, username: 'secondowner', token: env.OWNER_BOOTSTRAP_TOKEN });
  assert.equal(again.data.error, 'owner_exists');
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first()).n, 1);
  const envNoSecret = makeEnv({ OWNER_BOOTSTRAP_TOKEN: '' });
  assert.equal((await client(envNoSecret).post('admin/bootstrap', { ...body, token: '' })).status, 404);
});

test('dashboard shows real content counts', async () => {
  const env = makeEnv();
  const admin = await makeStaff(env, 'admin');
  const s = (await admin.c.get('admin/dashboard')).data.stats;
  assert.equal(s.games, 0);
  assert.equal(s.news, 0);
  assert.equal(s.staff, 1);
  assert.ok(!('users' in s) && !('open_tickets' in s));
});
