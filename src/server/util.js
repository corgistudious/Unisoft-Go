// Shared server helpers for Cloudflare Pages Functions (Web Crypto only, no Node APIs).

export const nowIso = (ms = Date.now()) => new Date(ms).toISOString();

export class HttpError extends Error {
  constructor(status, code, extra = {}) {
    super(code);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}
export const fail = (status, code, extra) => { throw new HttpError(status, code, extra); };

const SECURITY_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'DENY',
};

export function json(body, status = 200, headers = {}) {
  const h = new Headers(SECURITY_HEADERS);
  for (const [k, v] of Object.entries(headers)) {
    if (Array.isArray(v)) v.forEach((x) => h.append(k, x));
    else h.set(k, v);
  }
  return new Response(JSON.stringify(body), { status, headers: h });
}

/** Public, cacheable JSON (short edge/browser cache to save D1 reads). */
export function publicJson(body, maxAge = 60) {
  return json(body, 200, { 'cache-control': `public, max-age=${maxAge}` });
}

// ───────────── Randomness ─────────────
export const UID_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
export const UID_REGEX = /^[A-Z0-9]{5}$/;
// Recovery/ticket references avoid look-alike characters (0/O, 1/I/L).
export const REF_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Uniform random string from alphabet using rejection sampling (no modulo bias). */
export function randomString(length, alphabet = UID_ALPHABET) {
  const n = alphabet.length;
  const limit = 256 - (256 % n);
  let out = '';
  while (out.length < length) {
    const buf = crypto.getRandomValues(new Uint8Array(length * 2));
    for (const b of buf) {
      if (b < limit) out += alphabet[b % n];
      if (out.length === length) break;
    }
  }
  return out;
}

export const generateUid = () => randomString(5, UID_ALPHABET);

export function randomToken(bytes = 32) {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

// ───────────── Encoding / hashing ─────────────
export function b64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function fromB64url(str) {
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
const enc = new TextEncoder();

export async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return b64url(new Uint8Array(d));
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
export function safeEqualStr(a, b) {
  return timingSafeEqual(enc.encode(String(a)), enc.encode(String(b)));
}

// PBKDF2-SHA256. 100k iterations is the maximum Cloudflare Workers' Web Crypto accepts.
const PBKDF2_ITERATIONS = 100000;

export async function hashPassword(password, iterations = PBKDF2_ITERATIONS) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const bits = await pbkdf2(password, salt, iterations);
  return `pbkdf2_sha256$${iterations}$${b64url(salt)}$${b64url(bits)}`;
}

export async function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false;
  const [alg, iter, salt, hash] = stored.split('$');
  if (alg !== 'pbkdf2_sha256' || !iter || !salt || !hash) return false;
  const bits = await pbkdf2(password, fromB64url(salt), Number(iter));
  return timingSafeEqual(bits, fromB64url(hash));
}

async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', enc.encode(String(password).normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

/** A dummy hash used to equalise timing when a username does not exist. */
let dummyHash;
export async function burnPasswordCheck(password) {
  dummyHash ||= await hashPassword('unisoftgo-dummy-password');
  await verifyPassword(password, dummyHash);
}

// ───────────── Request helpers ─────────────
export async function readJson(request, maxBytes = 32 * 1024) {
  const type = request.headers.get('content-type') || '';
  if (!type.toLowerCase().startsWith('application/json')) fail(415, 'unsupported_media_type');
  const text = await request.text();
  if (text.length > maxBytes) fail(413, 'payload_too_large');
  try {
    const body = JSON.parse(text || '{}');
    if (!body || typeof body !== 'object' || Array.isArray(body)) fail(400, 'invalid_json');
    return body;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    fail(400, 'invalid_json');
  }
}

export function clientIp(request) {
  return request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
}

export async function ipHash(request, env) {
  return (await sha256(`${env.IP_HASH_SALT || 'usg'}|${clientIp(request)}`)).slice(0, 22);
}

// ───────────── Validation ─────────────
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function str(value, { field, min = 0, max = 200, required = false, multiline = false } = {}) {
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string' && typeof value !== 'number') fail(400, 'invalid_field', { field });
  let s = String(value).replace(CONTROL, '');
  if (!multiline) s = s.replace(/[\r\n\t]+/g, ' ');
  s = s.trim();
  if (required && !s) fail(400, 'field_required', { field });
  if (s.length < min) fail(400, 'field_too_short', { field, min });
  if (s.length > max) fail(400, 'field_too_long', { field, max });
  return s;
}

export function oneOf(value, allowed, field, fallback) {
  if ((value === undefined || value === '') && fallback !== undefined) return fallback;
  if (!allowed.includes(value)) fail(400, 'invalid_field', { field });
  return value;
}

export function optInt(value, field) {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) fail(400, 'invalid_field', { field });
  return n;
}

export function optDate(value, field) {
  if (value === undefined || value === null || value === '') return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) fail(400, 'invalid_field', { field });
  return d.toISOString();
}

export function url(value, field) {
  const s = str(value, { field, max: 500 });
  if (!s) return '';
  if (s.startsWith('/') && !s.startsWith('//')) return s; // same-site asset path
  let u;
  try { u = new URL(s); } catch { fail(400, 'invalid_url', { field }); }
  if (u.protocol !== 'https:') fail(400, 'invalid_url', { field });
  return u.toString();
}

export function slugify(s) {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\u0111/gi, 'd')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}

export const USERNAME_REGEX = /^[A-Za-z0-9_.]{4,24}$/;
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

export function validatePassword(pw, field = 'password') {
  if (typeof pw !== 'string' || !pw) fail(400, 'field_required', { field });
  if (pw.length < PASSWORD_MIN) fail(400, 'password_too_short', { field, min: PASSWORD_MIN });
  if (pw.length > PASSWORD_MAX) fail(400, 'field_too_long', { field, max: PASSWORD_MAX });
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) fail(400, 'password_too_weak', { field });
  return pw;
}

export function paging(params, maxPer = 24) {
  const page = Math.max(1, Math.min(1000, parseInt(params.get('page') || '1', 10) || 1));
  const per = Math.max(1, Math.min(maxPer, parseInt(params.get('per') || String(maxPer), 10) || maxPer));
  return { page, per, offset: (page - 1) * per };
}
