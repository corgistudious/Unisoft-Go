import {
  json, fail, nowIso, readJson, str, validatePassword, generateUid,
  hashPassword, verifyPassword, burnPasswordCheck, ipHash, UID_REGEX,
} from './util.js';
import {
  createSession, clearCookie, requireUser, revokeSessions,
  enforceRate, audit,
} from './auth.js';

const MAX_UID_ATTEMPTS = 12;

// The website has no player accounts. The `users` table only holds staff accounts of the admin panel
// (admin.unisoftgo.com); signing in requires a staff role.

export function publicUser(u, role) {
  return {
    uid: u.uid, username: u.username, display_name: u.display_name, status: u.status,
    created_at: u.created_at, role: role || null,
  };
}

export function validateDisplayName(v) {
  const s = str(v, { field: 'display_name', min: 2, max: 32, required: true });
  if (/[<>]/.test(s)) fail(400, 'invalid_field', { field: 'display_name' });
  return s;
}

/**
 * Insert a user and reserve a fresh 5-character UID atomically.
 * Both statements run in one D1 batch (a single transaction): if the random UID collides with ANY
 * UID ever issued (uid_reservations is never pruned), the whole batch rolls back and we retry.
 */
export async function createUserWithUid(env, { username, displayName, passwordHash }, uidSource = generateUid) {
  const norm = username.toLowerCase();
  for (let attempt = 0; attempt < MAX_UID_ATTEMPTS; attempt++) {
    const uid = uidSource();
    if (!UID_REGEX.test(uid)) throw new Error('UID generator produced an invalid value');
    const now = nowIso();
    try {
      await env.DB.batch([
        env.DB.prepare('INSERT INTO uid_reservations (uid, user_id, reserved_at) VALUES (?, NULL, ?)').bind(uid, now),
        env.DB.prepare(
          `INSERT INTO users (uid, username, username_norm, display_name, password_hash, status, created_at, updated_at, password_changed_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`
        ).bind(uid, username, norm, displayName, passwordHash, now, now, now),
        env.DB.prepare('UPDATE uid_reservations SET user_id = (SELECT id FROM users WHERE uid = ?) WHERE uid = ?').bind(uid, uid),
      ]);
      return await env.DB.prepare('SELECT * FROM users WHERE uid = ?').bind(uid).first();
    } catch (e) {
      const msg = String(e?.message || e);
      if (msg.includes('username_norm')) fail(409, 'username_taken');
      if (msg.includes('UNIQUE') && msg.includes('uid')) continue; // collision → new random UID
      throw e;
    }
  }
  // Repeated collisions mean the 36^5 namespace is (nearly) exhausted.
  fail(503, 'uid_space_exhausted');
}

export async function login({ request, env }) {
  const ip = await ipHash(request, env);
  const body = await readJson(request);
  const username = str(body.username, { field: 'username', max: 24 }).toLowerCase();
  const password = typeof body.password === 'string' ? body.password.slice(0, 256) : '';
  await enforceRate(env, `login:ip:${ip}`, 20, 600);
  await enforceRate(env, `login:user:${username}`, 8, 900);

  const user = username && await env.DB.prepare('SELECT * FROM users WHERE username_norm = ?').bind(username).first();
  if (!user) {
    await burnPasswordCheck(password);
    fail(401, 'invalid_credentials');
  }
  if (!(await verifyPassword(password, user.password_hash))) {
    await audit(env, request, user.id, 'auth.login_failed');
    fail(401, 'invalid_credentials');
  }
  // Only staff may sign in; a former staff member gets the same answer as a wrong password.
  const role = await env.DB.prepare('SELECT role FROM staff_roles WHERE user_id = ?').bind(user.id).first();
  if (!role) {
    await audit(env, request, user.id, 'auth.login_not_staff');
    fail(401, 'invalid_credentials');
  }
  if (user.status !== 'active') fail(403, 'account_suspended');

  const { cookie } = await createSession(env, request, user.id);
  await audit(env, request, user.id, 'auth.login');
  return json({ user: publicUser(user, role.role) }, 200, { 'set-cookie': cookie });
}

export async function logout({ env, auth }) {
  if (auth) await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(auth.sessionId).run();
  return json({ ok: true }, 200, { 'set-cookie': clearCookie(env) });
}

export async function me({ env, auth }) {
  if (!auth) return json({ user: null });
  return json({ user: publicUser(auth.user, auth.role) });
}

/** Confirm the primary password to unlock sensitive actions for a short window. */
export async function reauth({ request, env, auth }) {
  requireUser(auth);
  await enforceRate(env, `reauth:${auth.user.id}`, 8, 900);
  const body = await readJson(request);
  const row = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(auth.user.id).first();
  if (!(await verifyPassword(String(body.password || ''), row.password_hash))) {
    await audit(env, request, auth.user.id, 'auth.reauth_failed');
    fail(401, 'invalid_password');
  }
  await env.DB.prepare('UPDATE sessions SET reauth_at = ? WHERE id = ?').bind(nowIso(), auth.sessionId).run();
  return json({ ok: true });
}

export async function changePassword({ request, env, auth }) {
  requireUser(auth);
  const body = await readJson(request);
  const row = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(auth.user.id).first();
  await enforceRate(env, `pwchange:${auth.user.id}`, 6, 900);
  if (!(await verifyPassword(String(body.current_password || ''), row.password_hash))) fail(401, 'invalid_password', { field: 'current_password' });
  const next = validatePassword(body.new_password, 'new_password');
  if (body.confirm_password !== next) fail(400, 'password_mismatch', { field: 'confirm_password' });
  if (next.toLowerCase().includes(auth.user.username.toLowerCase())) fail(400, 'password_contains_username', { field: 'new_password' });
  const now = nowIso();
  await env.DB.prepare('UPDATE users SET password_hash = ?, password_changed_at = ?, updated_at = ? WHERE id = ?')
    .bind(await hashPassword(next), now, now, auth.user.id).run();
  await revokeSessions(env, auth.user.id, auth.sessionId); // other devices are signed out
  await env.DB.prepare('UPDATE sessions SET reauth_at = ? WHERE id = ?').bind(now, auth.sessionId).run();
  await audit(env, request, auth.user.id, 'account.password_changed');
  return json({ ok: true });
}


/** Permanently delete a user. Their UID stays in uid_reservations (tombstoned) and is never reissued. */
export async function deleteUserRecord(env, userId) {
  const now = nowIso();
  await env.DB.batch([
    env.DB.prepare('UPDATE uid_reservations SET released_at = ?, user_id = NULL WHERE user_id = ?').bind(now, userId),
    env.DB.prepare('DELETE FROM users WHERE id = ?').bind(userId),
  ]);
}
