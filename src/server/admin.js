import { json, fail, nowIso, readJson, str, oneOf, paging, safeEqualStr, ipHash, UID_REGEX } from './util.js';
import { requireUser, requireRole, hasRole, requireRecentReauth, revokeSessions, enforceRate, audit, ROLE_RANK } from './auth.js';
import { deleteUserRecord } from './account.js';

/**
 * One-time Owner provisioning. Requires the OWNER_BOOTSTRAP_TOKEN secret (set with
 * `wrangler pages secret put`), a signed-in account, and that no Owner exists yet.
 */
export async function bootstrapOwner({ request, env, auth }) {
  requireUser(auth);
  await enforceRate(env, `bootstrap:${await ipHash(request, env)}`, 5, 3600);
  const secret = env.OWNER_BOOTSTRAP_TOKEN;
  if (!secret || secret.length < 24) fail(404, 'not_found');
  const body = await readJson(request);
  if (!safeEqualStr(String(body.token || ''), secret)) {
    await audit(env, request, auth.user.id, 'staff.bootstrap_failed');
    fail(403, 'forbidden');
  }
  const now = nowIso();
  // Conditional insert: only succeeds while there is no owner at all.
  const r = await env.DB.prepare(
    `INSERT INTO staff_roles (user_id, role, granted_by, created_at, updated_at)
     SELECT ?, 'owner', NULL, ?, ? WHERE NOT EXISTS (SELECT 1 FROM staff_roles WHERE role = 'owner')
     ON CONFLICT(user_id) DO UPDATE SET role = 'owner', updated_at = excluded.updated_at`
  ).bind(auth.user.id, now, now).run();
  if (!r.meta?.changes) fail(409, 'owner_exists');
  await audit(env, request, auth.user.id, 'staff.owner_bootstrapped', `uid:${auth.user.uid}`);
  return json({ ok: true });
}

export async function dashboard({ env, auth }) {
  requireRole(auth, 'support');
  const now = nowIso();
  const q = (sql, ...a) => env.DB.prepare(sql).bind(...a);
  const res = await env.DB.batch([
    q('SELECT COUNT(*) AS n FROM users'),
    q("SELECT COUNT(*) AS n FROM users WHERE created_at > ?", nowIso(Date.now() - 7 * 86400000)),
    q("SELECT COUNT(*) AS n FROM games WHERE status = 'published'"),
    q("SELECT COUNT(*) AS n FROM news WHERE status = 'published' OR (status = 'scheduled' AND publish_at <= ?)", now),
    q("SELECT COUNT(*) AS n FROM giftcodes WHERE status = 'published' OR (status = 'scheduled' AND publish_at <= ?)", now),
    q("SELECT COUNT(*) AS n FROM support_tickets WHERE status IN ('open','in_review','waiting_for_player')"),
    q("SELECT COUNT(*) AS n FROM recovery_requests WHERE status IN ('pending','needs_info') AND expires_at > ?", now),
    q("SELECT COUNT(*) AS n FROM users WHERE status = 'deletion_requested'"),
  ]);
  const n = (i) => res[i].results[0].n;
  return json({
    stats: {
      users: n(0), users_7d: n(1), games: n(2), news: n(3), giftcodes: n(4),
      open_tickets: n(5), pending_recovery: n(6), deletion_requests: n(7),
    },
  });
}

// ───────────── Website users ─────────────

export async function listUsers({ env, auth, url }) {
  requireRole(auth, 'admin');
  const p = url.searchParams;
  const { per, offset, page } = paging(p, 50);
  const where = [];
  const args = [];
  const q = str(p.get('q'), { max: 40 });
  if (q) {
    if (UID_REGEX.test(q.toUpperCase())) { where.push('(u.uid = ? OR u.username_norm = ?)'); args.push(q.toUpperCase(), q.toLowerCase()); }
    else { where.push("(u.username_norm LIKE ? ESCAPE '\\' OR u.display_name LIKE ? ESCAPE '\\')"); const l = `%${q.toLowerCase().replace(/[\\%_]/g, (m) => '\\' + m)}%`; args.push(l, l); }
  }
  const status = p.get('status');
  if (status) { where.push('u.status = ?'); args.push(oneOf(status, ['active', 'suspended', 'deletion_requested'], 'status')); }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [rows, count] = await env.DB.batch([
    env.DB.prepare(`SELECT u.id, u.uid, u.username, u.display_name, u.status, u.created_at, r.role,
        (SELECT 1 FROM secondary_passwords s WHERE s.user_id = u.id) AS has_secondary
      FROM users u LEFT JOIN staff_roles r ON r.user_id = u.id ${w} ORDER BY u.id DESC LIMIT ? OFFSET ?`).bind(...args, per, offset),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM users u ${w}`).bind(...args),
  ]);
  return json({ items: rows.results.map((u) => ({ ...u, has_secondary: !!u.has_secondary })), total: count.results[0].n, page, per });
}

async function targetUser(env, uid) {
  if (!UID_REGEX.test(String(uid))) fail(404, 'not_found');
  const u = await env.DB.prepare('SELECT u.*, r.role FROM users u LEFT JOIN staff_roles r ON r.user_id = u.id WHERE u.uid = ?').bind(uid).first();
  if (!u) fail(404, 'not_found');
  return u;
}

function assertCanManage(auth, target) {
  if (target.id === auth.user.id) fail(403, 'cannot_modify_self');
  if (target.role && ROLE_RANK[target.role] >= ROLE_RANK[auth.role]) fail(403, 'forbidden');
}

export async function setUserStatus({ request, env, auth, params }) {
  requireRole(auth, 'admin');
  const target = await targetUser(env, params.uid);
  assertCanManage(auth, target);
  const body = await readJson(request);
  const status = oneOf(body.status, ['active', 'suspended'], 'status');
  await env.DB.prepare('UPDATE users SET status = ?, updated_at = ? WHERE id = ?').bind(status, nowIso(), target.id).run();
  if (status === 'suspended') await revokeSessions(env, target.id);
  await audit(env, request, auth.user.id, `user.${status === 'suspended' ? 'suspend' : 'reactivate'}`, `uid:${target.uid}`, str(body.reason, { max: 300 }));
  return json({ ok: true });
}

export async function deleteUser({ request, env, auth, params }) {
  requireRole(auth, 'admin');
  requireRecentReauth(auth);
  const target = await targetUser(env, params.uid);
  assertCanManage(auth, target);
  if (target.role) fail(409, 'remove_staff_role_first');
  await deleteUserRecord(env, target.id);
  await audit(env, request, auth.user.id, 'user.deleted', `uid:${target.uid}`);
  return json({ ok: true });
}

// ───────────── Staff & roles ─────────────

export async function listStaff({ env, auth }) {
  requireRole(auth, 'admin');
  const { results } = await env.DB.prepare(
    `SELECT u.uid, u.username, u.display_name, r.role, r.created_at, r.updated_at FROM staff_roles r JOIN users u ON u.id = r.user_id
     ORDER BY CASE r.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 WHEN 'moderator' THEN 2 ELSE 3 END, u.username`
  ).all();
  return json({ items: results });
}

/**
 * Owner may grant admin/moderator/support. Admin may grant moderator/support only.
 * The owner role can never be granted, changed or removed through this endpoint.
 */
export async function setRole({ request, env, auth, params }) {
  requireRole(auth, 'admin');
  requireRecentReauth(auth);
  const body = await readJson(request);
  const role = oneOf(body.role, ['admin', 'moderator', 'support', 'none'], 'role');
  const target = await targetUser(env, params.uid);
  if (target.id === auth.user.id) fail(403, 'cannot_modify_self');
  if (target.role === 'owner') fail(403, 'forbidden');
  if (target.role && ROLE_RANK[target.role] >= ROLE_RANK[auth.role]) fail(403, 'forbidden');
  if (role !== 'none' && ROLE_RANK[role] >= ROLE_RANK[auth.role]) fail(403, 'forbidden');
  if (target.status !== 'active') fail(409, 'account_not_active');
  const now = nowIso();
  if (role === 'none') {
    await env.DB.prepare('DELETE FROM staff_roles WHERE user_id = ?').bind(target.id).run();
  } else {
    await env.DB.prepare(
      `INSERT INTO staff_roles (user_id, role, granted_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET role = excluded.role, granted_by = excluded.granted_by, updated_at = excluded.updated_at`
    ).bind(target.id, role, auth.user.id, now, now).run();
  }
  await revokeSessions(env, target.id); // role changes take effect on next sign-in
  await audit(env, request, auth.user.id, 'staff.role_set', `uid:${target.uid}`, `${target.role || 'none'}->${role}`);
  return json({ ok: true });
}

// ───────────── Audit logs & settings ─────────────

export async function listAudit({ env, auth, url }) {
  requireRole(auth, 'admin');
  const p = url.searchParams;
  const { per, offset, page } = paging(p, 100);
  const where = [];
  const args = [];
  const action = str(p.get('action'), { max: 60 });
  if (action) { where.push("a.action LIKE ? ESCAPE '\\'"); args.push(`${action.replace(/[\\%_]/g, (m) => '\\' + m)}%`); }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const { results } = await env.DB.prepare(
    `SELECT a.id, a.action, a.target, a.detail, a.created_at, u.uid AS actor_uid, u.username AS actor_username
       FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id ${w} ORDER BY a.id DESC LIMIT ? OFFSET ?`
  ).bind(...args, per, offset).all();
  return json({ items: results, page, per });
}

// Optional official social links: each must be https on the platform's own domain (no look-alike or shortener links).
export const SOCIAL_HOSTS = {
  social_youtube: /(^|\.)youtube\.com$/,
  social_x: /(^|\.)(x|twitter)\.com$/,
  social_discord: /(^|\.)(discord\.gg|discord\.com)$/,
  social_tiktok: /(^|\.)tiktok\.com$/,
  social_instagram: /(^|\.)instagram\.com$/,
};
const SETTING_KEYS = ['fanpage_url', 'contact_email', 'company_name', 'company_location', 'company_address', 'maintenance_notice_en', ...Object.keys(SOCIAL_HOSTS)];

export async function getSettings({ env, auth }) {
  requireRole(auth, 'admin');
  const { results } = await env.DB.prepare('SELECT key, value, updated_at FROM site_settings').all();
  const settings = Object.fromEntries(results.filter((r) => SETTING_KEYS.includes(r.key)).map((r) => [r.key, r.value]));
  return json({ settings, editable: hasRole(auth, 'owner') });
}

export async function saveSettings({ request, env, auth }) {
  requireRole(auth, 'owner');
  const body = await readJson(request);
  const now = nowIso();
  const stmts = [];
  for (const key of SETTING_KEYS) {
    if (!(key in body)) continue;
    let value = str(body[key], { field: key, max: key.startsWith('maintenance') ? 1000 : 300, multiline: key.startsWith('maintenance') });
    if (key === 'fanpage_url' && value) {
      let u; try { u = new URL(value); } catch { fail(400, 'invalid_url', { field: key }); }
      if (u.protocol !== 'https:' || !/(^|\.)facebook\.com$|(^|\.)fb\.com$/.test(u.hostname)) fail(400, 'invalid_url', { field: key });
      value = u.toString();
    }
    if (SOCIAL_HOSTS[key] && value) {
      let u; try { u = new URL(value); } catch { fail(400, 'invalid_url', { field: key }); }
      if (u.protocol !== 'https:' || !SOCIAL_HOSTS[key].test(u.hostname)) fail(400, 'invalid_url', { field: key });
      value = u.toString();
    }
    if (key === 'contact_email' && value && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) fail(400, 'invalid_field', { field: key });
    stmts.push(env.DB.prepare(
      'INSERT INTO site_settings (key, value, is_public, updated_at) VALUES (?, ?, 1, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
    ).bind(key, value, now));
  }
  if (stmts.length) await env.DB.batch(stmts);
  await audit(env, request, auth.user.id, 'settings.update', '', Object.keys(body).filter((k) => SETTING_KEYS.includes(k)).join(','));
  return json({ ok: true });
}
