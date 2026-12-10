import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, client, registerUser } from './helpers.js';
import { createUserWithUid, deleteUserRecord } from '../src/server/account.js';
import { generateUid, UID_REGEX, UID_ALPHABET, hashPassword } from '../src/server/util.js';

test('registration creates account, 5-char UID, UTC timestamp and session', async () => {
  const env = makeEnv();
  const { res, c } = await registerUser(env, { username: 'NovaKnight', display_name: 'Nova' });
  assert.equal(res.status, 201);
  assert.match(res.data.user.uid, /^[A-Z0-9]{5}$/);
  assert.equal(res.data.user.username, 'NovaKnight');
  assert.match(res.data.user.created_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.equal(res.data.user.status, 'active');
  assert.match(res.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/);
  assert.match(res.headers.get('set-cookie'), /Secure/);
  const me = await c.get('auth/me');
  assert.equal(me.data.user.uid, res.data.user.uid);
  const row = await env.DB.prepare('SELECT password_hash FROM users WHERE uid = ?').bind(res.data.user.uid).first();
  assert.ok(row.password_hash.startsWith('pbkdf2_sha256$'));
  assert.ok(!row.password_hash.includes('CorrectHorse42'));
  assert.ok(!JSON.stringify(me.data).includes('pbkdf2'));
});

test('registration validates inputs', async () => {
  const env = makeEnv();
  const c = client(env);
  const base = { display_name: 'Ok Name', username: 'gooduser', password: 'Abcdefgh12', confirm_password: 'Abcdefgh12', accept_terms: true };
  assert.equal((await c.post('auth/register', { ...base, accept_terms: false })).data.error, 'terms_required');
  assert.equal((await c.post('auth/register', { ...base, confirm_password: 'nope' })).data.error, 'password_mismatch');
  assert.equal((await c.post('auth/register', { ...base, password: 'short1', confirm_password: 'short1' })).data.error, 'password_too_short');
  assert.equal((await c.post('auth/register', { ...base, username: 'a b' })).data.error, 'invalid_username');
  assert.equal((await c.post('auth/register', { ...base, display_name: '<script>' })).data.error, 'invalid_field');
});

test('usernames are unique case-insensitively', async () => {
  const env = makeEnv();
  await registerUser(env, { username: 'DragonLord' });
  const dup = await registerUser(env, { username: 'dragonlord' });
  assert.equal(dup.res.status, 409);
  assert.equal(dup.res.data.error, 'username_taken');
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
  const { username, password, user } = await registerUser(env);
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
  const { username } = await registerUser(env);
  let last;
  for (let i = 0; i < 10; i++) last = await client(env).post('auth/login', { username, password: 'nopenope11' });
  assert.equal(last.status, 429);
});

test('sessions expire (idle and absolute)', async () => {
  const env = makeEnv();
  const { c } = await registerUser(env);
  await env.DB.prepare('UPDATE sessions SET expires_at = ?').bind(new Date(Date.now() - 1000).toISOString()).run();
  assert.equal((await c.get('auth/me')).data.user, null);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM sessions').first()).n, 0);

  const u2 = await registerUser(env);
  await env.DB.prepare('UPDATE sessions SET last_seen_at = ?').bind(new Date(Date.now() - 3 * 86400000).toISOString()).run();
  assert.equal((await u2.c.get('auth/me')).data.user, null);
});

test('session tokens are stored hashed, never in plaintext', async () => {
  const env = makeEnv();
  const { c } = await registerUser(env);
  const token = c.cookie.split('=')[1];
  const row = await env.DB.prepare('SELECT id FROM sessions').first();
  assert.notEqual(row.id, token);
});

test('password change requires current password and revokes other sessions', async () => {
  const env = makeEnv();
  const { c, username, password } = await registerUser(env);
  const other = client(env);
  await other.post('auth/login', { username, password });
  assert.ok((await other.get('auth/me')).data.user);
  assert.equal((await c.post('account/password', { current_password: 'wrong', new_password: 'NewPassw0rd!', confirm_password: 'NewPassw0rd!' })).status, 401);
  const ok = await c.post('account/password', { current_password: password, new_password: 'NewPassw0rd!', confirm_password: 'NewPassw0rd!' });
  assert.equal(ok.status, 200);
  assert.ok((await c.get('auth/me')).data.user, 'current session kept');
  assert.equal((await other.get('auth/me')).data.user, null, 'other session revoked');
  assert.equal((await client(env).post('auth/login', { username, password: 'NewPassw0rd!' })).status, 200);
});

test('secondary password: reauth required, must differ from primary, stored hashed', async () => {
  const env = makeEnv();
  const { c, password, user } = await registerUser(env);
  // Registration grants a fresh re-auth window; expire it to test the requirement.
  await env.DB.prepare('UPDATE sessions SET reauth_at = NULL').run();
  const body = { secondary_password: 'Second4ry!pw', confirm_password: 'Second4ry!pw' };
  assert.equal((await c.post('account/secondary-password', body)).data.error, 'reauth_required');
  assert.equal((await c.post('auth/reauth', { password: 'bad' })).status, 401);
  assert.equal((await c.post('auth/reauth', { password })).status, 200);
  assert.equal((await c.post('account/secondary-password', { secondary_password: password, confirm_password: password })).data.error, 'secondary_same_as_primary');
  assert.equal((await c.post('account/secondary-password', body)).status, 200);
  assert.equal((await c.get('auth/me')).data.user.secondary_password_set, true);
  const row = await env.DB.prepare('SELECT s.hash FROM secondary_passwords s JOIN users u ON u.id = s.user_id WHERE u.uid = ?').bind(user.uid).first();
  assert.ok(row.hash.startsWith('pbkdf2_sha256$'));
  // It can never be used to log in.
  assert.equal((await client(env).post('auth/login', { username: user.username, password: 'Second4ry!pw' })).status, 401);
});

test('display name update and UID/creation date immutability', async () => {
  const env = makeEnv();
  const { c, user } = await registerUser(env);
  const r = await c.put('account/profile', { display_name: 'New Name', uid: 'HACKD', created_at: '2000-01-01' });
  assert.equal(r.status, 200);
  const me = (await c.get('auth/me')).data.user;
  assert.equal(me.display_name, 'New Name');
  assert.equal(me.uid, user.uid);
  assert.equal(me.created_at, user.created_at);
});

test('CSRF: cross-origin and non-JSON writes are rejected', async () => {
  const env = makeEnv();
  const { c } = await registerUser(env);
  assert.equal((await c.raw('POST', 'auth/logout', {}, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await c.raw('POST', 'auth/logout', {}, { 'content-type': 'text/plain' })).status, 415);
});
