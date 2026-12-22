import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, client, createAccount, makeStaff } from './helpers.js';
import { createUserWithUid, deleteUserRecord } from '../src/server/account.js';
import { generateUid, UID_REGEX, UID_ALPHABET, hashPassword } from '../src/server/util.js';

test('staff sign-in: cookie flags, hashed password, no hash in responses', async () => {
  const env = makeEnv();
  const { res, c, user } = await makeStaff(env, 'admin');
  assert.equal(res.status, 200);
  assert.match(user.uid, /^[A-Z0-9]{5}$/);
  assert.equal(user.role, 'admin');
  assert.match(res.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/);
  assert.match(res.headers.get('set-cookie'), /Secure/);
  const me = await c.get('auth/me');
  assert.equal(me.data.user.uid, user.uid);
  const row = await env.DB.prepare('SELECT password_hash FROM users WHERE uid = ?').bind(user.uid).first();
  assert.ok(row.password_hash.startsWith('pbkdf2_sha256$'));
  assert.ok(!JSON.stringify(me.data).includes('pbkdf2'));
});

test('the website has no public sign-up, account, ticket or recovery endpoints', async () => {
  const env = makeEnv();
  const c = client(env);
  const body = { display_name: 'Ok Name', username: 'gooduser', password: 'Abcdefgh12', confirm_password: 'Abcdefgh12', accept_terms: true };
  for (const [m, p] of [['POST', 'auth/register'], ['PUT', 'account/profile'], ['POST', 'account/password'], ['POST', 'account/secondary-password'],
    ['GET', 'account/sessions'], ['POST', 'account/deletion'], ['POST', 'recovery/request'], ['POST', 'recovery/complete'],
    ['GET', 'tickets'], ['POST', 'tickets'], ['GET', 'admin/users'], ['GET', 'admin/tickets'], ['GET', 'admin/recovery']]) {
    const r = await c.raw(m, p, m === 'GET' ? undefined : body);
    assert.equal(r.status, 404, `${m} ${p}`);
  }
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first()).n, 0);
});

test('accounts without a staff role cannot sign in (same answer as a wrong password)', async () => {
  const env = makeEnv();
  const ex = await createAccount(env, null);
  assert.equal(ex.res.status, 401);
  assert.equal(ex.res.data.error, 'invalid_credentials');
  // An old session of a user whose role was removed no longer counts.
  const s = await makeStaff(env, 'support');
  await env.DB.prepare('DELETE FROM staff_roles WHERE user_id = ?').bind(s.id).run();
  assert.equal((await s.c.get('auth/me')).data.user, null);
});

test('UID generator: regex, alphabet and rough uniformity', () => {
  const counts = Object.fromEntries([...UID_ALPHABET].map((ch) => [ch, 0]));
  for (let i = 0; i < 20000; i++) {
    const uid = generateUid();
    assert.match(uid, UID_REGEX);
    for (const ch of uid) counts[ch]++;
  }
  const expected = (20000 * 5) / 36;
  for (const n of Object.values(counts)) assert.ok(Math.abs(n - expected) < expected * 0.15, `char frequency ${n} too far from ${expected}`);
  assert.equal(36 ** 5, 60466176);
});

test('UID collisions are retried and unique constraint holds', async () => {
  const env = makeEnv();
  const hash = await hashPassword('Whatever123', 1000);
  const seq = ['AAAAA', 'AAAAA', 'AAAAA', 'BBBBB'];
  const a = await createUserWithUid(env, { username: 'first1', displayName: 'First', passwordHash: hash }, () => seq.shift());
  assert.equal(a.uid, 'AAAAA');
  const b = await createUserWithUid(env, { username: 'second2', displayName: 'Second', passwordHash: hash }, () => seq.shift());
  assert.equal(b.uid, 'BBBBB');
  // A forced endless collision ends in a bounded failure instead of a loop.
  await assert.rejects(
    createUserWithUid(env, { username: 'third3', displayName: 'Third', passwordHash: hash }, () => 'AAAAA'),
    (e) => e.code === 'uid_space_exhausted',
  );
  const orphan = await env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE username_norm = ?').bind('third3').first();
  assert.equal(orphan.n, 0, 'failed batch must roll back');
});

test('UIDs of deleted accounts are never reissued', async () => {
  const env = makeEnv();
  const hash = await hashPassword('Whatever123', 1000);
  const u = await createUserWithUid(env, { username: 'gone1', displayName: 'Gone', passwordHash: hash }, () => 'ZZZZ9');
  await deleteUserRecord(env, u.id);
  const tomb = await env.DB.prepare('SELECT * FROM uid_reservations WHERE uid = ?').bind('ZZZZ9').first();
  assert.ok(tomb.released_at);
  assert.equal(tomb.user_id, null);
  const seq = ['ZZZZ9', 'ZZZZ8'];
  const v = await createUserWithUid(env, { username: 'new1', displayName: 'New', passwordHash: hash }, () => seq.shift());
  assert.equal(v.uid, 'ZZZZ8');
});

test('UID column rejects malformed values at the database level', async () => {
  const env = makeEnv();
  await assert.rejects(env.DB.prepare("INSERT INTO uid_reservations (uid, reserved_at) VALUES ('abc12', 'x')").run());
  await assert.rejects(env.DB.prepare("INSERT INTO uid_reservations (uid, reserved_at) VALUES ('AB12', 'x')").run());
  await assert.rejects(env.DB.prepare("INSERT INTO uid_reservations (uid, reserved_at) VALUES ('AB-12', 'x')").run());
});

test('login: generic errors, success, logout, suspension', async () => {
  const env = makeEnv();
  const { username, password, user } = await makeStaff(env, 'moderator');
  const c = client(env);
  const bad = await c.post('auth/login', { username, password: 'wrongpass99' });
  const unknown = await c.post('auth/login', { username: 'nobody_here', password: 'wrongpass99' });
  assert.equal(bad.status, 401);
  assert.deepEqual(bad.data, unknown.data);
  const ok = await c.post('auth/login', { username: username.toUpperCase(), password });
  assert.equal(ok.status, 200);
  assert.equal((await c.get('auth/me')).data.user.uid, user.uid);
  await c.post('auth/logout');
  assert.equal((await c.get('auth/me')).data.user, null);

  await env.DB.prepare("UPDATE users SET status = 'suspended' WHERE uid = ?").bind(user.uid).run();
  assert.equal((await c.post('auth/login', { username, password })).data.error, 'account_suspended');
});

test('login brute-force protection', async () => {
  const env = makeEnv();
  const { username } = await makeStaff(env, 'support');
  let last;
  for (let i = 0; i < 10; i++) last = await client(env).post('auth/login', { username, password: 'nopenope11' });
  assert.equal(last.status, 429);
});

test('sessions expire (idle and absolute)', async () => {
  const env = makeEnv();
  const { c } = await makeStaff(env, 'support');
  await env.DB.prepare('UPDATE sessions SET expires_at = ?').bind(new Date(Date.now() - 1000).toISOString()).run();
  assert.equal((await c.get('auth/me')).data.user, null);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM sessions').first()).n, 0);

  const u2 = await makeStaff(env, 'support');
  await env.DB.prepare('UPDATE sessions SET last_seen_at = ?').bind(new Date(Date.now() - 3 * 86400000).toISOString()).run();
  assert.equal((await u2.c.get('auth/me')).data.user, null);
});

test('session tokens are stored hashed, never in plaintext', async () => {
  const env = makeEnv();
  const { c } = await makeStaff(env, 'support');
  const token = c.cookie.split('=')[1];
  const row = await env.DB.prepare('SELECT id FROM sessions').first();
  assert.notEqual(row.id, token);
});

test('staff password change requires current password and revokes other sessions', async () => {
  const env = makeEnv();
  const { c, username, password } = await makeStaff(env, 'support');
  const other = client(env);
  await other.post('auth/login', { username, password });
  assert.ok((await other.get('auth/me')).data.user);
  assert.equal((await c.post('admin/me/password', { current_password: 'wrong', new_password: 'NewPassw0rd!', confirm_password: 'NewPassw0rd!' })).status, 401);
  const ok = await c.post('admin/me/password', { current_password: password, new_password: 'NewPassw0rd!', confirm_password: 'NewPassw0rd!' });
  assert.equal(ok.status, 200);
  assert.ok((await c.get('auth/me')).data.user, 'current session kept');
  assert.equal((await other.get('auth/me')).data.user, null, 'other session revoked');
  assert.equal((await client(env).post('auth/login', { username, password: 'NewPassw0rd!' })).status, 200);
});

test('re-auth: wrong password rejected, right password accepted', async () => {
  const env = makeEnv();
  const { c, password } = await makeStaff(env, 'admin');
  assert.equal((await c.post('auth/reauth', { password: 'bad' })).status, 401);
  assert.equal((await c.post('auth/reauth', { password })).status, 200);
});

test('CSRF: cross-origin and non-JSON writes are rejected', async () => {
  const env = makeEnv();
  const { c } = await makeStaff(env, 'support');
  assert.equal((await c.raw('POST', 'auth/logout', {}, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await c.raw('POST', 'auth/logout', {}, { 'content-type': 'text/plain' })).status, 415);
});
