import { json, HttpError } from './util.js';
import { loadAuth } from './auth.js';
import * as account from './account.js';
import * as recovery from './recovery.js';
import * as content from './content.js';
import * as tickets from './tickets.js';
import * as admin from './admin.js';

// ───────────── Site mode ─────────────
// One codebase + one D1 database, served on two hostnames:
//   unisoftgo.com        → 'public' : player website; every admin/* endpoint is disabled.
//   admin.unisoftgo.com  → 'admin'  : staff panel only; just sign-in/session endpoints + admin/*.
// 'all' (both) is only for local development/tests and must be set explicitly via SITE_MODE.
export const DEFAULT_PUBLIC_URL = 'https://unisoftgo.com';
export const DEFAULT_ADMIN_URL = 'https://admin.unisoftgo.com';
const ADMIN_HOST_ALLOWED = new Set(['GET health', 'GET settings', 'POST auth/login', 'POST auth/logout', 'POST auth/reauth', 'GET auth/me']);

export function siteMode(url, env = {}) {
  if (['public', 'admin', 'all'].includes(env.SITE_MODE)) return env.SITE_MODE;
  const host = url.hostname.toLowerCase();
  if (env.ADMIN_URL) { try { if (new URL(env.ADMIN_URL).hostname === host) return 'admin'; } catch { /* ignore */ } }
  // admin.unisoftgo.com, admin.<anything>, or a Pages project/preview named "*-admin" (e.g. unisoftgo-admin.pages.dev)
  if (host.startsWith('admin.') || /-admin\.pages\.dev$/.test(host)) return 'admin';
  return 'public';
}

export function siteInfo(url, env = {}) {
  return { mode: siteMode(url, env), public_url: env.PUBLIC_URL || DEFAULT_PUBLIC_URL, admin_url: env.ADMIN_URL || DEFAULT_ADMIN_URL };
}

function routeAllowed(mode, method, pattern) {
  if (mode === 'all') return true;
  const isAdmin = pattern.startsWith('admin/');
  if (mode === 'public') return !isAdmin;
  return isAdmin || ADMIN_HOST_ALLOWED.has(`${method === 'HEAD' ? 'GET' : method} ${pattern}`);
}

// [method, pattern, handler]. ":name" captures one path segment.
const ROUTES = [
  ['GET', 'health', () => json({ ok: true, service: 'UniSoftGo' })],
  ['GET', 'home', content.home],
  ['GET', 'settings', content.settings],
  ['GET', 'games', content.listGames],
  ['GET', 'games/:slug', content.getGame],
  ['GET', 'news', content.listNews],
  ['GET', 'news/:slug', content.getNews],
  ['GET', 'events', content.listEvents],
  ['GET', 'events/:slug', content.getEvent],
  ['GET', 'giftcodes', content.listGiftcodes],
  ['GET', 'help', content.listHelp],
  ['GET', 'help/:slug', content.getHelp],

  ['POST', 'auth/register', account.register],
  ['POST', 'auth/login', account.login],
  ['POST', 'auth/logout', account.logout],
  ['POST', 'auth/reauth', account.reauth],
  ['GET', 'auth/me', account.me],

  ['PUT', 'account/profile', account.updateProfile],
  ['POST', 'account/password', account.changePassword],
  ['POST', 'account/secondary-password', account.setSecondaryPassword],
  ['GET', 'account/sessions', account.listSessions],
  ['POST', 'account/sessions/logout-others', account.logoutOthers],
  ['POST', 'account/deletion', account.requestDeletion],
  ['DELETE', 'account/deletion', account.cancelDeletion],

  ['POST', 'recovery/request', recovery.createRequest],
  ['POST', 'recovery/complete', recovery.completeRecovery],

  ['GET', 'tickets', tickets.myTickets],
  ['POST', 'tickets', tickets.createTicket],
  ['GET', 'tickets/:ref', tickets.getMyTicket],
  ['POST', 'tickets/:ref/messages', tickets.replyMyTicket],
  ['POST', 'tickets/:ref/close', tickets.closeMyTicket],

  ['POST', 'admin/bootstrap', admin.bootstrapOwner],
  ['GET', 'admin/dashboard', admin.dashboard],
  ['GET', 'admin/options', content.adminOptions],
  ['GET', 'admin/users', admin.listUsers],
  ['POST', 'admin/users/:uid/status', admin.setUserStatus],
  ['DELETE', 'admin/users/:uid', admin.deleteUser],
  ['GET', 'admin/staff', admin.listStaff],
  ['POST', 'admin/staff/:uid', admin.setRole],
  ['GET', 'admin/audit', admin.listAudit],
  ['GET', 'admin/settings', admin.getSettings],
  ['PUT', 'admin/settings', admin.saveSettings],
  ['GET', 'admin/tickets', tickets.staffList],
  ['GET', 'admin/tickets/:ref', tickets.staffGet],
  ['POST', 'admin/tickets/:ref', tickets.staffUpdate],
  ['GET', 'admin/recovery', recovery.adminList],
  ['POST', 'admin/recovery/:id/status', recovery.adminUpdateStatus],
  ['POST', 'admin/recovery/:id/issue-code', recovery.adminIssueCode],
  ['GET', 'admin/content/:entity', content.adminList],
  ['POST', 'admin/content/:entity', content.adminCreate],
  ['GET', 'admin/content/:entity/:id', content.adminGet],
  ['PUT', 'admin/content/:entity/:id', content.adminUpdate],
  ['DELETE', 'admin/content/:entity/:id', content.adminDelete],
];

const COMPILED = ROUTES.map(([method, pattern, handler]) => ({
  method, handler, pattern, parts: pattern.split('/'),
}));

function match(method, path, mode) {
  const segs = path.split('/').filter(Boolean);
  let methodMismatch = false;
  for (const r of COMPILED) {
    if (r.parts.length !== segs.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < segs.length; i++) {
      const p = r.parts[i];
      if (p.startsWith(':')) {
        try { params[p.slice(1)] = decodeURIComponent(segs[i]); } catch { ok = false; break; }
      } else if (p !== segs[i]) { ok = false; break; }
    }
    if (!ok || !routeAllowed(mode, r.method, r.pattern)) continue;
    if (r.method !== method && !(method === 'HEAD' && r.method === 'GET')) { methodMismatch = true; continue; }
    return { handler: r.handler, params };
  }
  return { methodMismatch };
}

/** Entry point used by functions/api/[[path]].js and by the test-suite. */
export async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/?/, '');
  try {
    if (!env.DB) return json({ error: 'database_not_configured' }, 503);
    const mode = siteMode(url, env);
    const m = match(request.method, path, mode);
    if (!m.handler) return json({ error: m.methodMismatch ? 'method_not_allowed' : 'not_found' }, m.methodMismatch ? 405 : 404);

    if (!['GET', 'HEAD'].includes(request.method)) {
      // CSRF defence: same-origin only, and JSON-only bodies (cross-site forms cannot send them without CORS).
      const origin = request.headers.get('origin');
      if (origin && origin !== url.origin) return json({ error: 'bad_origin' }, 403);
      const type = request.headers.get('content-type') || '';
      if (!type.toLowerCase().startsWith('application/json')) return json({ error: 'unsupported_media_type' }, 415);
    }

    const auth = await loadAuth(env, request);
    return await m.handler({ request, env, auth, params: m.params, url, site: siteInfo(url, env) });
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.code, ...e.extra }, e.status);
    console.error('api_error', path, e?.message);
    return json({ error: 'server_error' }, 500);
  }
}
