import { json, fail, nowIso, readJson, str, oneOf, optInt, randomString, REF_ALPHABET, paging } from './util.js';
import { requireUser, requireRole, hasRole, enforceRate, audit } from './auth.js';

export const TICKET_CATEGORIES = ['account', 'bug', 'technical', 'purchase', 'report', 'other'];
export const TICKET_STATUSES = ['open', 'in_review', 'waiting_for_player', 'resolved', 'closed'];

// ───────────── Player side (always scoped to the signed-in user) ─────────────

export async function myTickets({ env, auth }) {
  requireUser(auth);
  const { results } = await env.DB.prepare(
    `SELECT t.ref, t.category, t.subject, t.status, t.created_at, t.updated_at, g.title AS game_title
       FROM support_tickets t LEFT JOIN games g ON g.id = t.game_id
      WHERE t.user_id = ? ORDER BY t.updated_at DESC LIMIT 100`
  ).bind(auth.user.id).all();
  return json({ items: results });
}

export async function createTicket({ request, env, auth }) {
  requireUser(auth);
  await enforceRate(env, `ticket:create:${auth.user.id}`, 5, 3600);
  const body = await readJson(request);
  const category = oneOf(body.category, TICKET_CATEGORIES, 'category');
  const subject = str(body.subject, { field: 'subject', min: 4, max: 120, required: true });
  const description = str(body.description, { field: 'description', min: 10, max: 5000, required: true, multiline: true });
  const ingameUid = str(body.ingame_uid, { field: 'ingame_uid', max: 40 });
  const gameId = optInt(body.game_id, 'game_id');
  if (gameId && !(await env.DB.prepare("SELECT 1 FROM games WHERE id = ? AND status = 'published'").bind(gameId).first())) fail(400, 'invalid_field', { field: 'game_id' });
  const now = nowIso();
  for (let i = 0; i < 5; i++) {
    const ref = `T-${randomString(6, REF_ALPHABET)}`;
    try {
      const row = await env.DB.prepare(
        `INSERT INTO support_tickets (ref, user_id, game_id, category, subject, ingame_uid, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?) RETURNING id`
      ).bind(ref, auth.user.id, gameId, category, subject, ingameUid, now, now).first();
      await env.DB.prepare('INSERT INTO support_messages (ticket_id, author_id, is_staff, body, created_at) VALUES (?, ?, 0, ?, ?)')
        .bind(row.id, auth.user.id, description, now).run();
      return json({ ref }, 201);
    } catch (e) {
      if (!String(e?.message).includes('UNIQUE')) throw e;
    }
  }
  fail(503, 'try_again');
}

async function loadTicket(env, ref) {
  return env.DB.prepare(
    `SELECT t.*, g.title AS game_title, u.uid AS user_uid, u.username AS user_username, u.display_name AS user_display_name
       FROM support_tickets t LEFT JOIN games g ON g.id = t.game_id JOIN users u ON u.id = t.user_id WHERE t.ref = ?`
  ).bind(String(ref).toUpperCase().slice(0, 12)).first();
}

/** Staff may read a ticket if Admin+, or Support/Moderator when it is unassigned or assigned to them. */
function staffCanAccess(auth, t) {
  if (hasRole(auth, 'admin')) return true;
  return hasRole(auth, 'support') && (t.assigned_to === null || t.assigned_to === auth.user.id);
}

async function messages(env, ticketId) {
  const { results } = await env.DB.prepare(
    `SELECT m.id, m.is_staff, m.body, m.created_at, CASE WHEN m.is_staff = 1 THEN 'UniSoftGo Support' ELSE u.display_name END AS author
       FROM support_messages m LEFT JOIN users u ON u.id = m.author_id WHERE m.ticket_id = ? ORDER BY m.id LIMIT 500`
  ).bind(ticketId).all();
  return results;
}

export async function getMyTicket({ env, auth, params }) {
  requireUser(auth);
  const t = await loadTicket(env, params.ref);
  // Same 404 for "doesn't exist" and "not yours" so refs can't be probed.
  if (!t || t.user_id !== auth.user.id) fail(404, 'not_found');
  return json({
    ticket: { ref: t.ref, category: t.category, subject: t.subject, status: t.status, ingame_uid: t.ingame_uid, game_title: t.game_title, created_at: t.created_at, updated_at: t.updated_at },
    messages: await messages(env, t.id),
  });
}

export async function replyMyTicket({ request, env, auth, params }) {
  requireUser(auth);
  await enforceRate(env, `ticket:reply:${auth.user.id}`, 30, 3600);
  const t = await loadTicket(env, params.ref);
  if (!t || t.user_id !== auth.user.id) fail(404, 'not_found');
  if (t.status === 'closed') fail(409, 'ticket_closed');
  const body = str((await readJson(request)).body, { field: 'body', min: 1, max: 5000, required: true, multiline: true });
  const now = nowIso();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO support_messages (ticket_id, author_id, is_staff, body, created_at) VALUES (?, ?, 0, ?, ?)').bind(t.id, auth.user.id, body, now),
    env.DB.prepare("UPDATE support_tickets SET status = CASE WHEN status IN ('waiting_for_player','resolved') THEN 'in_review' ELSE status END, updated_at = ? WHERE id = ?").bind(now, t.id),
  ]);
  return json({ ok: true });
}

export async function closeMyTicket({ request, env, auth, params }) {
  requireUser(auth);
  const t = await loadTicket(env, params.ref);
  if (!t || t.user_id !== auth.user.id) fail(404, 'not_found');
  await env.DB.prepare("UPDATE support_tickets SET status = 'closed', updated_at = ? WHERE id = ?").bind(nowIso(), t.id).run();
  await audit(env, request, auth.user.id, 'ticket.closed_by_player', t.ref);
  return json({ ok: true });
}

// ───────────── Staff side ─────────────

export async function staffList({ env, auth, url }) {
  requireRole(auth, 'support');
  const p = url.searchParams;
  const { per, offset, page } = paging(p, 50);
  const where = [];
  const args = [];
  const status = p.get('status');
  if (status === 'active') where.push("t.status IN ('open','in_review','waiting_for_player')");
  else if (status) { where.push('t.status = ?'); args.push(oneOf(status, TICKET_STATUSES, 'status')); }
  if (!hasRole(auth, 'admin')) { where.push('(t.assigned_to IS NULL OR t.assigned_to = ?)'); args.push(auth.user.id); }
  if (p.get('mine') === '1') { where.push('t.assigned_to = ?'); args.push(auth.user.id); }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [rows, count] = await env.DB.batch([
    env.DB.prepare(`SELECT t.ref, t.category, t.subject, t.status, t.updated_at, t.created_at, g.title AS game_title, u.uid AS user_uid,
        a.username AS assigned_username
      FROM support_tickets t JOIN users u ON u.id = t.user_id LEFT JOIN games g ON g.id = t.game_id LEFT JOIN users a ON a.id = t.assigned_to
      ${w} ORDER BY t.updated_at DESC LIMIT ? OFFSET ?`).bind(...args, per, offset),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM support_tickets t ${w}`).bind(...args),
  ]);
  return json({ items: rows.results, total: count.results[0].n, page, per });
}

export async function staffGet({ env, auth, params }) {
  requireRole(auth, 'support');
  const t = await loadTicket(env, params.ref);
  if (!t || !staffCanAccess(auth, t)) fail(404, 'not_found');
  const { user_id, ...ticket } = t;
  return json({ ticket, messages: await messages(env, t.id) });
}

export async function staffUpdate({ request, env, auth, params }) {
  requireRole(auth, 'support');
  const t = await loadTicket(env, params.ref);
  if (!t || !staffCanAccess(auth, t)) fail(404, 'not_found');
  const body = await readJson(request);
  const now = nowIso();
  const stmts = [];
  const changes = [];
  if (body.reply) {
    const reply = str(body.reply, { field: 'reply', max: 5000, multiline: true });
    if (reply) {
      stmts.push(env.DB.prepare('INSERT INTO support_messages (ticket_id, author_id, is_staff, body, created_at) VALUES (?, ?, 1, ?, ?)').bind(t.id, auth.user.id, reply, now));
      changes.push('reply');
    }
  }
  const status = body.status ? oneOf(body.status, TICKET_STATUSES, 'status') : (body.reply ? (t.status === 'open' ? 'in_review' : t.status) : t.status);
  let assigned = t.assigned_to;
  if (body.assign === 'me') assigned = auth.user.id;
  else if (body.assign === 'none' && hasRole(auth, 'admin')) assigned = null;
  else if (body.assign === 'none' && t.assigned_to === auth.user.id) assigned = null;
  if (status !== t.status) changes.push(`status:${t.status}->${status}`);
  if (assigned !== t.assigned_to) changes.push('assignment');
  stmts.push(env.DB.prepare('UPDATE support_tickets SET status = ?, assigned_to = ?, updated_at = ? WHERE id = ?').bind(status, assigned, now, t.id));
  await env.DB.batch(stmts);
  await audit(env, request, auth.user.id, 'ticket.staff_update', t.ref, changes.join(','));
  return json({ ok: true });
}
