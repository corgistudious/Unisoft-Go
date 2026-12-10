import {
  json, fail, nowIso, readJson, str, validatePassword, USERNAME_REGEX, generateUid,
  hashPassword, verifyPassword, burnPasswordCheck, ipHash, UID_REGEX,
} from './util.js';
import {
  createSession, clearCookie, requireUser, requireRecentReauth, revokeSessions,
  enforceRate, audit,
} from './auth.js';

const MAX_UID_ATTEMPTS = 12;

export function publicUser(u, role, secondary) {
  return {
    uid: u.uid, username: u.username, display_name: u.display_name, status: u.status,
    created_at: u.created_at, role: role || null,
    ...(secondary === undefined ? {} : { secondary_password_set: !!secondary }),
  };
}

function validateDisplayName(v) {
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

export async function register({ request, env }) {
  const ip = await ipHash(request, env);
  await enforceRate(env, `register:${ip}`, 5, 3600);
  const body = await readJson(request);
  const displayName = validateDisplayName(body.display_name);
  const username = str(body.username, { field: 'username', required: true, max: 24 });
  if (!USERNAME_REGEX.test(username)) fail(400, 'invalid_username', { field: 'username' });
  const password = validatePassword(body.password);
  if (body.confirm_password !== password) fail(400, 'password_mismatch', { field: 'confirm_password' });
  if (password.toLowerCase().includes(username.toLowerCase())) fail(400, 'password_contains_username', { field: 'password' });
  if (body.accept_terms !== true) fail(400, 'terms_required', { field: 'accept_terms' });

  const exists = await env.DB.prepare('SELECT 1 FROM users WHERE username_norm = ?').bind(username.toLowerCase()).first();
  if (exists) fail(409, 'username_taken', { field: 'username' });

  const user = await createUserWithUid(env, { username, displayName, passwordHash: await hashPassword(password) });
  await audit(env, request, user.id, 'account.register', `uid:${user.uid}`);
  const { cookie } = await createSession(env, request, user.id);
  return json({ user: publicUser(user, null, false) }, 201, { 'set-cookie': cookie });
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
  if (user.status === 'suspended') fail(403, 'account_suspended');

  const { cookie } = await createSession(env, request, user.id);
  await audit(env, request, user.id, 'auth.login');
  const role = await env.DB.prepare('SELECT role FROM staff_roles WHERE user_id = ?').bind(user.id).first();
  return json({ user: publicUser(user, role?.role) }, 200, { 'set-cookie': cookie });
}

export async function logout({ env, auth }) {
  if (auth) await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(auth.sessionId).run();
  return json({ ok: true }, 200, { 'set-cookie': clearCookie(env) });
}

export async function me({ env, auth }) {
  if (!auth) return json({ user: null });
  const sec = await env.DB.prepare('SELECT 1 FROM secondary_passwords WHERE user_id = ?').bind(auth.user.id).first();
  return json({ user: publicUser(auth.user, auth.role, sec) });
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

export async function updateProfile({ request, env, auth }) {
  requireUser(auth);
  const body = await readJson(request);
  const displayName = validateDisplayName(body.display_name);
  await env.DB.prepare('UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?').bind(displayName, nowIso(), auth.user.id).run();
  await audit(env, request, auth.user.id, 'account.display_name');
  return json({ ok: true, display_name: displayName });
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
  const sec = await env.DB.prepare('SELECT hash FROM secondary_passwords WHERE user_id = ?').bind(auth.user.id).first();
  if (sec && await verifyPassword(next, sec.hash)) fail(400, 'password_same_as_secondary', { field: 'new_password' });
  const now = nowIso();
  await env.DB.prepare('UPDATE users SET password_hash = ?, password_changed_at = ?, updated_at = ? WHERE id = ?')
    .bind(await hashPassword(next), now, now, auth.user.id).run();
  await revokeSessions(env, auth.user.id, auth.sessionId); // other devices are signed out
  await env.DB.prepare('UPDATE sessions SET reauth_at = ? WHERE id = ?').bind(now, auth.sessionId).run();
  await audit(env, request, auth.user.id, 'account.password_changed');
  return json({ ok: true });
}

export async function setSecondaryPassword({ request, env, auth }) {
  requireUser(auth);
  requireRecentReauth(auth);
  const body = await readJson(request);
  const pw = validatePassword(body.secondary_password, 'secondary_password');
  if (body.confirm_password !== pw) fail(400, 'password_mismatch', { field: 'confirm_password' });
  const user = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(auth.user.id).first();
  if (await verifyPassword(pw, user.password_hash)) fail(400, 'secondary_same_as_primary', { field: 'secondary_password' });
  const now = nowIso();
  const existing = await env.DB.prepare('SELECT 1 FROM secondary_passwords WHERE user_id = ?').bind(auth.user.id).first();
  await env.DB.prepare(
    `INSERT INTO secondary_passwords (user_id, hash, created_at, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET hash = excluded.hash, updated_at = excluded.updated_at`
  ).bind(auth.user.id, await hashPassword(pw), now, now).run();
  await audit(env, request, auth.user.id, existing ? 'account.secondary_changed' : 'account.secondary_set');
  return json({ ok: true });
}

export async function listSessions({ env, auth }) {
  requireUser(auth);
  const { results } = await env.DB.prepare(
    'SELECT id, created_at, last_seen_at, user_agent FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY last_seen_at DESC LIMIT 20'
  ).bind(auth.user.id, nowIso()).all();
  return json({
    sessions: results.map((s) => ({
      current: s.id === auth.sessionId, created_at: s.created_at, last_seen_at: s.last_seen_at, user_agent: s.user_agent,
    })),
  });
}

export async function logoutOthers({ request, env, auth }) {
  requireUser(auth);
  await revokeSessions(env, auth.user.id, auth.sessionId);
  await audit(env, request, auth.user.id, 'account.logout_others');
  return json({ ok: true });
}

export async function requestDeletion({ request, env, auth }) {
  requireUser(auth);
  requireRecentReauth(auth);
  if (auth.role === 'owner') fail(400, 'owner_cannot_delete');
  await env.DB.prepare("UPDATE users SET status = 'deletion_requested', updated_at = ? WHERE id = ?").bind(nowIso(), auth.user.id).run();
  await audit(env, request, auth.user.id, 'account.deletion_requested');
  return json({ ok: true });
}

export async function cancelDeletion({ request, env, auth }) {
  requireUser(auth);
  await env.DB.prepare("UPDATE users SET status = 'active', updated_at = ? WHERE id = ? AND status = 'deletion_requested'").bind(nowIso(), auth.user.id).run();
  await audit(env, request, auth.user.id, 'account.deletion_cancelled');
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
