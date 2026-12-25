import { fail, nowIso, randomToken, sha256, ipHash } from './util.js';

export const SESSION_TTL_MS = 7 * 24 * 3600 * 1000;     // absolute session lifetime
export const SESSION_IDLE_MS = 2 * 24 * 3600 * 1000;    // idle timeout
export const REAUTH_WINDOW_MS = 10 * 60 * 1000;         // sensitive actions need a password within 10 min

export const ROLE_RANK = { support: 1, moderator: 2, admin: 3, owner: 4 };

// "__Host-" prefix pins the cookie to this exact host, HTTPS and path "/".
export function cookieName(env) {
  return env.INSECURE_COOKIES === '1' ? 'usg_session' : '__Host-usg_session';
}

function sessionCookie(env, token, maxAgeSec) {
  const secure = env.INSECURE_COOKIES === '1' ? '' : '; Secure';
  return `${cookieName(env)}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`;
}
export const clearCookie = (env) => sessionCookie(env, '', 0);

function readCookie(request, name) {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}

/** Create a session and return the Set-Cookie header value. */
export async function createSession(env, request, userId, { reauth = true } = {}) {
  const token = randomToken(32);
  const id = await sha256(token);
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO sessions (id, user_id, created_at, last_seen_at, expires_at, reauth_at, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).bind(id, userId, nowIso(now), nowIso(now), nowIso(now + SESSION_TTL_MS), reauth ? nowIso(now) : null,
    (request.headers.get('user-agent') || '').slice(0, 200)).run();
  return { cookie: sessionCookie(env, token, Math.floor(SESSION_TTL_MS / 1000)), sessionId: id };
}

/** Resolve the current session → { session, user, role } or null. */
export async function loadAuth(env, request) {
  const token = readCookie(request, cookieName(env));
  if (!token || token.length > 100) return null;
  const id = await sha256(token);
  const row = await env.DB.prepare(
    `SELECT s.id AS sid, s.created_at AS s_created, s.last_seen_at, s.expires_at, s.reauth_at,
            u.id, u.uid, u.username, u.display_name, u.status, u.created_at, u.password_changed_at,
            r.role
       FROM sessions s JOIN users u ON u.id = s.user_id
       LEFT JOIN staff_roles r ON r.user_id = u.id
      WHERE s.id = ?`
  ).bind(id).first();
  if (!row) return null;
  const now = Date.now();
  if (Date.parse(row.expires_at) <= now || Date.parse(row.last_seen_at) + SESSION_IDLE_MS <= now) {
    await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(id).run();
    return null;
  }
  // Only active staff accounts have sessions that count (the website has no player accounts).
  if (row.status !== 'active' || !row.role) return null;
  // Touch at most every 5 minutes to save D1 writes.
  if (now - Date.parse(row.last_seen_at) > 5 * 60 * 1000) {
    await env.DB.prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?').bind(nowIso(now), id).run();
  }
  return {
    sessionId: row.sid,
    reauthAt: row.reauth_at,
    role: row.role || null,
    user: {
      id: row.id, uid: row.uid, username: row.username, display_name: row.display_name,
      status: row.status, created_at: row.created_at,
    },
  };
}

export function requireUser(auth) {
  if (!auth) fail(401, 'auth_required');
  return auth;
}

export function requireRole(auth, minRole) {
  requireUser(auth);
  if (!auth.role || ROLE_RANK[auth.role] < ROLE_RANK[minRole]) fail(403, 'forbidden');
  return auth;
}

export function hasRole(auth, minRole) {
  return !!(auth?.role && ROLE_RANK[auth.role] >= ROLE_RANK[minRole]);
}

export function requireRecentReauth(auth) {
  if (!auth.reauthAt || Date.parse(auth.reauthAt) + REAUTH_WINDOW_MS < Date.now()) fail(403, 'reauth_required');
}

export async function revokeSessions(env, userId, exceptSessionId = null) {
  if (exceptSessionId) {
    await env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').bind(userId, exceptSessionId).run();
  } else {
    await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId).run();
  }
}

// ───────────── Rate limiting (fixed window in D1) ─────────────
/**
 * Returns true when allowed. `key` should already identify the bucket, e.g. "login:ip:<hash>".
 * Uses a single UPSERT … RETURNING so concurrent requests cannot both read a stale count.
 */
export async function rateLimit(env, key, limit, windowSec) {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - (now % windowSec);
  const hashed = await sha256(key);
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN rate_limits.window_start = excluded.window_start THEN rate_limits.count + 1 ELSE 1 END,
       window_start = excluded.window_start
     RETURNING count`
  ).bind(hashed, windowStart).first();
  if (Math.random() < 0.01) {
    await env.DB.prepare('DELETE FROM rate_limits WHERE window_start < ?').bind(now - 86400).run();
  }
  return (row?.count ?? 1) <= limit;
}

export async function enforceRate(env, key, limit, windowSec) {
  if (!(await rateLimit(env, key, limit, windowSec))) fail(429, 'rate_limited');
}

// ───────────── Audit log ─────────────
export async function audit(env, request, actorId, action, target = '', detail = '') {
  await env.DB.prepare(
    'INSERT INTO audit_logs (actor_id, action, target, detail, ip_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).bind(actorId ?? null, action, String(target).slice(0, 120), String(detail).slice(0, 500),
    request ? await ipHash(request, env) : '', nowIso()).run();
}
