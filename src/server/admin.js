import {
  json, fail, nowIso, readJson, str, oneOf, paging, safeEqualStr, ipHash, UID_REGEX, USERNAME_REGEX,
  validatePassword, hashPassword,
} from './util.js';
import { requireRole, hasRole, requireRecentReauth, revokeSessions, enforceRate, audit, ROLE_RANK, createSession } from './auth.js';
import { createUserWithUid, deleteUserRecord, publicUser, validateDisplayName } from './account.js';

/**
 * One-time Owner provisioning on admin.unisoftgo.com. Requires the OWNER_BOOTSTRAP_TOKEN secret (set with
 * `wrangler pages secret put`) and that no Owner exists yet. It creates the Owner's staff account
 * (the website itself has no public sign-up) and signs it in.
 */
export async function bootstrapOwner({ request, env }) {
  await enforceRate(env, `bootstrap:${await ipHash(request, env)}`, 5, 3600);
  const secret = env.OWNER_BOOTSTRAP_TOKEN;
  if (!secret || secret.length < 24) fail(404, 'not_found');
  const body = await readJson(request);
  if (!safeEqualStr(String(body.token || ''), secret)) {
    await audit(env, request, null, 'staff.bootstrap_failed');
    fail(403, 'forbidden');
  }
  if (await env.DB.prepare("SELECT 1 FROM staff_roles WHERE role = 'owner'").first()) fail(409, 'owner_exists');
  const { username, displayName, password } = validateNewStaff(body);
  const user = await createUserWithUid(env, { username, displayName, passwordHash: await hashPassword(password) });
  const now = nowIso();
  // Conditional insert: only succeeds while there is still no owner (guards against a race).
  const r = await env.DB.prepare(
    `INSERT INTO staff_roles (user_id, role, granted_by, created_at, updated_at)
     SELECT ?, 'owner', NULL, ?, ? WHERE NOT EXISTS (SELECT 1 FROM staff_roles WHERE role = 'owner')`
  ).bind(user.id, now, now).run();
  if (!r.meta?.changes) { await deleteUserRecord(env, user.id); fail(409, 'owner_exists'); }
  await audit(env, request, user.id, 'staff.owner_bootstrapped', `uid:${user.uid}`);
  const { cookie } = await createSession(env, request, user.id);
  return json({ ok: true, user: publicUser(user, 'owner') }, 201, { 'set-cookie': cookie });
}

function validateNewStaff(body) {
  const displayName = validateDisplayName(body.display_name);
  const username = str(body.username, { field: 'username', required: true, max: 24 });
  if (!USERNAME_REGEX.test(username)) fail(400, 'invalid_username', { field: 'username' });
  const password = validatePassword(body.password);
  if (body.confirm_password !== undefined && body.confirm_password !== password) fail(400, 'password_mismatch', { field: 'confirm_password' });
  if (password.toLowerCase().includes(username.toLowerCase())) fail(400, 'password_contains_username', { field: 'password' });
  return { username, displayName, password };
}

export async function dashboard({ env, auth }) {
  requireRole(auth, 'support');
  const now = nowIso();
  const q = (sql, ...a) => env.DB.prepare(sql).bind(...a);
  const res = await env.DB.batch([
    q("SELECT COUNT(*) AS n FROM games WHERE status = 'published'"),
    q("SELECT COUNT(*) AS n FROM news WHERE status = 'published' OR (status = 'scheduled' AND publish_at <= ?)", now),
    q("SELECT COUNT(*) AS n FROM events WHERE (status = 'published' OR (status = 'scheduled' AND publish_at <= ?)) AND (ends_at IS NULL OR ends_at > ?)", now, now),
    q("SELECT COUNT(*) AS n FROM giftcodes WHERE (status = 'published' OR (status = 'scheduled' AND publish_at <= ?)) AND (expires_at IS NULL OR expires_at > ?)", now, now),
    q("SELECT COUNT(*) AS n FROM help_articles WHERE status = 'published'"),
    q("SELECT COUNT(*) AS n FROM news WHERE status IN ('draft','scheduled')"),
    q('SELECT COUNT(*) AS n FROM staff_roles'),
  ]);
  const n = (i) => res[i].results[0].n;
  return json({
    stats: { games: n(0), news: n(1), events: n(2), giftcodes: n(3), help: n(4), news_drafts: n(5), staff: n(6) },
  });
}

async function targetUser(env, uid) {
  if (!UID_REGEX.test(String(uid))) fail(404, 'not_found');
  const u = await env.DB.prepare('SELECT u.*, r.role FROM users u LEFT JOIN staff_roles r ON r.user_id = u.id WHERE u.uid = ?').bind(uid).first();
  if (!u) fail(404, 'not_found');
  return u;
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

/** Owner creates a staff account (there is no public sign-up). Admin may create moderator/support accounts. */
export async function createStaff({ request, env, auth }) {
  requireRole(auth, 'admin');
  requireRecentReauth(auth);
  await enforceRate(env, `staff:create:${auth.user.id}`, 20, 3600);
  const body = await readJson(request);
  const role = oneOf(body.role, ['admin', 'moderator', 'support'], 'role');
  if (ROLE_RANK[role] >= ROLE_RANK[auth.role]) fail(403, 'forbidden');
  const { username, displayName, password } = validateNewStaff(body);
  const exists = await env.DB.prepare('SELECT 1 FROM users WHERE username_norm = ?').bind(username.toLowerCase()).first();
  if (exists) fail(409, 'username_taken', { field: 'username' });
  const user = await createUserWithUid(env, { username, displayName, passwordHash: await hashPassword(password) });
  const now = nowIso();
  await env.DB.prepare('INSERT INTO staff_roles (user_id, role, granted_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
    .bind(user.id, role, auth.user.id, now, now).run();
  await audit(env, request, auth.user.id, 'staff.created', `uid:${user.uid}`, role);
  return json({ ok: true, uid: user.uid }, 201);
}

/** Set a new temporary password for a lower-ranked staff member; their sessions are signed out. */
export async function resetStaffPassword({ request, env, auth, params }) {
  requireRole(auth, 'admin');
  requireRecentReauth(auth);
  const target = await targetUser(env, params.uid);
  if (target.id === auth.user.id) fail(403, 'cannot_modify_self');
  if (!target.role || ROLE_RANK[target.role] >= ROLE_RANK[auth.role]) fail(403, 'forbidden');
  const body = await readJson(request);
  const password = validatePassword(body.password);
  if (password.toLowerCase().includes(target.username.toLowerCase())) fail(400, 'password_contains_username', { field: 'password' });
  const now = nowIso();
  await env.DB.prepare('UPDATE users SET password_hash = ?, password_changed_at = ?, updated_at = ? WHERE id = ?')
    .bind(await hashPassword(password), now, now, target.id).run();
  await revokeSessions(env, target.id);
  await audit(env, request, auth.user.id, 'staff.password_reset', `uid:${target.uid}`);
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
const SETTING_KEYS = ['fanpage_url', 'contact_email', 'company_name', 'company_location', 'company_address', 'maintenance_notice_en', 'maintenance_notice_vi', ...Object.keys(SOCIAL_HOSTS)];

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
