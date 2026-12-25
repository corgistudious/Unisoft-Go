import { freshDb } from './d1-shim.js';
import { handleApi } from '../src/server/api.js';
import { createUserWithUid } from '../src/server/account.js';
import { hashPassword } from '../src/server/util.js';

export const ORIGIN = 'https://unisoftgo.test';

let ipCounter = 0;

/** A tiny client with its own cookie jar and IP address. */
export function client(env, { ip } = {}) {
  const myIp = ip || `10.0.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`;
  let cookie = '';
  const call = async (method, path, body, extraHeaders = {}) => {
    const headers = { origin: ORIGIN, 'cf-connecting-ip': myIp, ...extraHeaders };
    if (cookie) headers.cookie = cookie;
    if (body !== undefined || !['GET', 'HEAD'].includes(method)) headers['content-type'] ??= 'application/json';
    const res = await handleApi(new Request(`${ORIGIN}/api/${path}`, {
      method, headers, body: body === undefined ? (['GET', 'HEAD'].includes(method) ? undefined : '{}') : JSON.stringify(body),
    }), env);
    const set = res.headers.get('set-cookie');
    if (set) {
      const [pair] = set.split(';');
      cookie = pair.endsWith('=') ? '' : pair;
    }
    let data = null;
    try { data = await res.json(); } catch { /* empty */ }
    return { status: res.status, data, headers: res.headers };
  };
  return {
    get: (p) => call('GET', p),
    post: (p, b, h) => call('POST', p, b, h),
    put: (p, b) => call('PUT', p, b),
    del: (p, b) => call('DELETE', p, b),
    raw: call,
    get cookie() { return cookie; },
    set cookie(v) { cookie = v; },
  };
}

export function makeEnv(extra = {}) {
  return { DB: freshDb(), SITE_MODE: 'all', OWNER_BOOTSTRAP_TOKEN: 'test-bootstrap-token-0123456789abcdef', ...extra };
}

let userCounter = 0;
/**
 * Create a panel account directly in the database (the website has no public sign-up) and sign it in.
 * role = null creates a former staff member / non-staff row, which must not be able to sign in.
 */
export async function createAccount(env, role = null, overrides = {}) {
  const username = overrides.username || `staff${++userCounter}x`;
  const password = overrides.password || 'CorrectHorse42';
  const user = await createUserWithUid(env, {
    username, displayName: overrides.display_name || `Staff ${userCounter}`, passwordHash: await hashPassword(password, 1000),
  });
  if (role) {
    const now = new Date().toISOString();
    await env.DB.prepare('INSERT INTO staff_roles (user_id, role, created_at, updated_at) VALUES (?, ?, ?, ?)').bind(user.id, role, now, now).run();
  }
  const c = client(env);
  const res = await c.post('auth/login', { username, password });
  return { c, res, username, password, user: res.data?.user || { uid: user.uid, username, id: user.id }, id: user.id };
}

export const makeStaff = (env, role) => createAccount(env, role);
