import {
  json, fail, nowIso, readJson, str, oneOf, validatePassword, verifyPassword, hashPassword,
  burnPasswordCheck, randomString, REF_ALPHABET, sha256, safeEqualStr, ipHash,
} from './util.js';
import { enforceRate, rateLimit, audit, requireRole, requireRecentReauth, hasRole } from './auth.js';

export const RECOVERY_REQUEST_TTL_MS = 7 * 24 * 3600 * 1000;
export const RECOVERY_CODE_TTL_MS = 10 * 60 * 1000;
export const RECOVERY_CODE_MAX_ATTEMPTS = 5;

const newRequestId = () => `RR-${randomString(8, REF_ALPHABET)}`;
const normalizeCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
const codeHash = (requestId, code) => sha256(`recovery|${requestId}|${normalizeCode(code)}`);

/**
 * Step 1–3: create a recovery request. The response is identical whether or not the username exists
 * and whether or not the supplied information matched, so it can't be used to probe accounts or
 * to guess creation dates / secondary passwords. Submitted values are never stored.
 */
export async function createRequest({ request, env }) {
  const ip = await ipHash(request, env);
  await enforceRate(env, `recovery:ip:${ip}`, 5, 3600);
  const body = await readJson(request);
  const username = str(body.username, { field: 'username', required: true, max: 24 }).toLowerCase();
  const method = oneOf(body.method, ['creation_date', 'secondary_password'], 'method');

  const user = await env.DB.prepare('SELECT id, created_at FROM users WHERE username_norm = ?').bind(username).first();
  let verification = 'no_account';
  if (method === 'creation_date') {
    const date = str(body.creation_date, { field: 'creation_date', required: true, max: 10 });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail(400, 'invalid_field', { field: 'creation_date' });
    if (user) verification = user.created_at.slice(0, 10) === date ? 'matched' : 'not_matched';
  } else {
    const pw = typeof body.secondary_password === 'string' ? body.secondary_password.slice(0, 256) : '';
    if (!pw) fail(400, 'field_required', { field: 'secondary_password' });
    if (user) {
      // Per-account limit on secondary-password guesses.
      if (!(await rateLimit(env, `recovery:secondary:${user.id}`, 5, 86400))) {
        verification = 'locked';
      } else {
        const sec = await env.DB.prepare('SELECT hash FROM secondary_passwords WHERE user_id = ?').bind(user.id).first();
        if (sec) verification = (await verifyPassword(pw, sec.hash)) ? 'matched' : 'not_matched';
        else { await burnPasswordCheck(pw); verification = 'not_matched'; }
      }
    } else {
      await burnPasswordCheck(pw);
    }
  }
  if (user && !(await rateLimit(env, `recovery:user:${user.id}`, 3, 86400))) {
    // Silently refuse to create more requests for this account today; respond the same way.
    return json({ request_id: newRequestId(), expires_at: nowIso(Date.now() + RECOVERY_REQUEST_TTL_MS) }, 201);
  }

  const id = newRequestId();
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO recovery_requests (id, user_id, method, verification, status, created_at, updated_at, expires_at, ip_hash)
     VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?)`
  ).bind(id, user?.id ?? null, method, verification, nowIso(now), nowIso(now), nowIso(now + RECOVERY_REQUEST_TTL_MS), ip).run();
  await audit(env, request, user?.id ?? null, 'recovery.requested', id, `method:${method}`);
  return json({ request_id: id, expires_at: nowIso(now + RECOVERY_REQUEST_TTL_MS) }, 201);
}

/** Steps 7–8: redeem the one-time code issued by staff and set a new password. */
export async function completeRecovery({ request, env }) {
  const ip = await ipHash(request, env);
  await enforceRate(env, `recovery:complete:${ip}`, 10, 3600);
  const body = await readJson(request);
  const requestId = str(body.request_id, { field: 'request_id', required: true, max: 20 }).toUpperCase();
  const code = normalizeCode(body.code);
  if (!code) fail(400, 'field_required', { field: 'code' });
  const newPassword = validatePassword(body.new_password, 'new_password');
  if (body.confirm_password !== newPassword) fail(400, 'password_mismatch', { field: 'confirm_password' });

  const req = await env.DB.prepare('SELECT * FROM recovery_requests WHERE id = ?').bind(requestId).first();
  const now = Date.now();
  const generic = () => fail(400, 'invalid_or_expired_code');
  if (!req || req.status !== 'approved' || !req.user_id) generic();
  const rc = await env.DB.prepare(
    `SELECT * FROM recovery_codes WHERE request_id = ? AND consumed_at IS NULL AND invalidated_at IS NULL
     ORDER BY id DESC LIMIT 1`
  ).bind(requestId).first();
  if (!rc || Date.parse(rc.expires_at) <= now || rc.attempts >= RECOVERY_CODE_MAX_ATTEMPTS) generic();

  if (!safeEqualStr(await codeHash(requestId, code), rc.code_hash)) {
    const attempts = rc.attempts + 1;
    await env.DB.prepare(
      `UPDATE recovery_codes SET attempts = ?, invalidated_at = CASE WHEN ? >= ? THEN ? ELSE invalidated_at END WHERE id = ?`
    ).bind(attempts, attempts, RECOVERY_CODE_MAX_ATTEMPTS, nowIso(now), rc.id).run();
    await audit(env, request, req.user_id, 'recovery.code_failed', requestId);
    generic();
  }

  const user = await env.DB.prepare('SELECT username FROM users WHERE id = ?').bind(req.user_id).first();
  if (!user) generic();
  if (newPassword.toLowerCase().includes(user.username.toLowerCase())) fail(400, 'password_contains_username', { field: 'new_password' });

  // Consume first with a conditional update so a replayed / concurrent request cannot use it twice.
  const consumed = await env.DB.prepare(
    'UPDATE recovery_codes SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL AND invalidated_at IS NULL'
  ).bind(nowIso(now), rc.id).run();
  if (!consumed.meta?.changes) generic();

  const hash = await hashPassword(newPassword);
  const ts = nowIso();
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET password_hash = ?, password_changed_at = ?, updated_at = ? WHERE id = ?').bind(hash, ts, ts, req.user_id),
    env.DB.prepare("UPDATE recovery_requests SET status = 'completed', updated_at = ? WHERE id = ?").bind(ts, requestId),
    env.DB.prepare('UPDATE recovery_codes SET invalidated_at = ? WHERE request_id = ? AND consumed_at IS NULL AND invalidated_at IS NULL').bind(ts, requestId),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(req.user_id),
  ]);
  await audit(env, request, req.user_id, 'recovery.completed', requestId);
  return json({ ok: true });
}

// ───────────── Staff side ─────────────

export async function adminList({ env, auth, url }) {
  requireRole(auth, 'support');
  const status = url.searchParams.get('status') || 'open';
  const where = status === 'open' ? "r.status IN ('pending','needs_info','approved')" : status === 'all' ? '1=1' : 'r.status = ?2';
  const stmt = env.DB.prepare(
    `SELECT r.id, r.method, r.verification, r.status, r.staff_note, r.created_at, r.updated_at, r.expires_at,
            u.uid, u.username, u.display_name, u.created_at AS account_created_at, u.status AS account_status,
            (SELECT COUNT(*) FROM recovery_requests r2 WHERE r2.ip_hash = r.ip_hash AND r2.created_at > ?1) AS same_ip_24h
       FROM recovery_requests r LEFT JOIN users u ON u.id = r.user_id
      WHERE ${where} ORDER BY r.created_at DESC LIMIT 100`
  );
  const dayAgo = nowIso(Date.now() - 86400000);
  const { results } = await (where.includes('?2') ? stmt.bind(dayAgo, status) : stmt.bind(dayAgo)).all();
  const now = Date.now();
  return json({
    items: results.map((r) => ({
      ...r,
      status: ['pending', 'needs_info'].includes(r.status) && Date.parse(r.expires_at) < now ? 'expired' : r.status,
      // Support staff only see the account handle; creation date is visible to Admin+.
      account_created_at: hasRole(auth, 'admin') ? r.account_created_at : undefined,
    })),
  });
}

export async function adminUpdateStatus({ request, env, auth, params }) {
  requireRole(auth, 'support');
  const body = await readJson(request);
  const allowed = hasRole(auth, 'admin') ? ['needs_info', 'rejected', 'pending'] : ['needs_info'];
  const status = oneOf(body.status, allowed, 'status');
  const note = str(body.note, { field: 'note', max: 1000, multiline: true });
  const req = await env.DB.prepare('SELECT status FROM recovery_requests WHERE id = ?').bind(params.id).first();
  if (!req) fail(404, 'not_found');
  if (['completed', 'rejected'].includes(req.status)) fail(409, 'request_closed');
  const ts = nowIso();
  await env.DB.batch([
    env.DB.prepare('UPDATE recovery_requests SET status = ?, staff_note = ?, reviewed_by = ?, updated_at = ? WHERE id = ?')
      .bind(status, note, auth.user.id, ts, params.id),
    env.DB.prepare('UPDATE recovery_codes SET invalidated_at = ? WHERE request_id = ? AND consumed_at IS NULL AND invalidated_at IS NULL')
      .bind(ts, params.id),
  ]);
  await audit(env, request, auth.user.id, `recovery.${status}`, params.id);
  return json({ ok: true });
}

/**
 * Admin/Owner only. Issues a single-use 10-minute code after the reviewer has verified ownership
 * through additional evidence. The plaintext code is returned exactly once and stored only as a hash.
 */
export async function adminIssueCode({ request, env, auth, params }) {
  requireRole(auth, 'admin');
  requireRecentReauth(auth);
  const body = await readJson(request);
  if (body.ownership_verified !== true) fail(400, 'ownership_confirmation_required', { field: 'ownership_verified' });
  const note = str(body.note, { field: 'note', min: 10, max: 1000, required: true, multiline: true });
  const req = await env.DB.prepare('SELECT * FROM recovery_requests WHERE id = ?').bind(params.id).first();
  if (!req) fail(404, 'not_found');
  if (!req.user_id) fail(409, 'request_has_no_account');
  if (!['pending', 'needs_info', 'approved'].includes(req.status) || Date.parse(req.expires_at) < Date.now()) fail(409, 'request_closed');
  const target = await env.DB.prepare('SELECT r.role FROM staff_roles r WHERE r.user_id = ?').bind(req.user_id).first();
  if (target?.role === 'owner' && auth.role !== 'owner') fail(403, 'forbidden');
  if (req.user_id === auth.user.id) fail(403, 'cannot_self_approve');

  const code = randomString(10, REF_ALPHABET);
  const ts = Date.now();
  await env.DB.batch([
    env.DB.prepare('UPDATE recovery_codes SET invalidated_at = ? WHERE request_id = ? AND consumed_at IS NULL AND invalidated_at IS NULL')
      .bind(nowIso(ts), params.id),
    env.DB.prepare(
      'INSERT INTO recovery_codes (request_id, user_id, code_hash, issued_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).bind(params.id, req.user_id, await codeHash(params.id, code), auth.user.id, nowIso(ts), nowIso(ts + RECOVERY_CODE_TTL_MS)),
    env.DB.prepare("UPDATE recovery_requests SET status = 'approved', staff_note = ?, reviewed_by = ?, updated_at = ? WHERE id = ?")
      .bind(note, auth.user.id, nowIso(ts), params.id),
  ]);
  await audit(env, request, auth.user.id, 'recovery.code_issued', params.id);
  return json({ code: `${code.slice(0, 5)}-${code.slice(5)}`, expires_at: nowIso(ts + RECOVERY_CODE_TTL_MS) });
}
