import {
  json, publicJson, fail, nowIso, readJson, str, oneOf, optInt, optDate, url, slugify, paging,
} from './util.js';
import { requireRole, audit, requireRecentReauth } from './auth.js';

export const NEWS_CATEGORIES = ['announcement', 'update', 'patch_notes', 'maintenance', 'developer'];
export const EVENT_TYPES = ['publisher', 'game', 'seasonal', 'community', 'maintenance'];

// Visible-to-public predicates (always evaluated server-side).
const LIVE = (alias = '') => `(${alias}status = 'published' OR (${alias}status = 'scheduled' AND ${alias}publish_at IS NOT NULL AND ${alias}publish_at <= ?))`;

const GAME_PUBLIC = `id, slug, title, logo_url, banner_url, cover_url, description_en, description_vi, genres, platforms,
  release_status, screenshots, trailer_url, version, download_links, play_url, featured, is_new, updated_at`;
const GAME_CARD = 'id, slug, title, logo_url, cover_url, banner_url, genres, platforms, release_status, featured, is_new, play_url';
const NEWS_CARD = 'n.id, n.slug, n.game_id, n.category, n.featured, n.title_en, n.title_vi, n.summary_en, n.summary_vi, n.image_url, n.publish_at, n.created_at';
const EVENT_CARD = 'e.id, e.slug, e.game_id, e.event_type, e.title_en, e.title_vi, e.description_en, e.description_vi, e.banner_url, e.starts_at, e.ends_at';
const GIFT_PUBLIC = `c.id, c.code, c.title_en, c.title_vi, c.description_en, c.description_vi, c.instructions_en, c.instructions_vi,
  c.publish_at, c.created_at, c.expires_at, g.slug AS game_slug, g.title AS game_title, g.logo_url AS game_logo`;

const parseGame = (g) => g && ({
  ...g,
  featured: !!g.featured, is_new: !!g.is_new,
  screenshots: g.screenshots ? safeJson(g.screenshots, []) : undefined,
  download_links: g.download_links ? safeJson(g.download_links, {}) : undefined,
});
function safeJson(s, fb) { try { return JSON.parse(s); } catch { return fb; } }
const like = (q) => `%${q.replace(/[\\%_]/g, (m) => '\\' + m)}%`;

// ───────────── Public endpoints ─────────────

export async function home({ env }) {
  const now = nowIso();
  const [games, news, events, codes, settings] = await env.DB.batch([
    env.DB.prepare(`SELECT ${GAME_CARD} FROM games WHERE status = 'published' ORDER BY featured DESC, sort_order, id DESC LIMIT 8`),
    env.DB.prepare(`SELECT ${NEWS_CARD} FROM news n WHERE ${LIVE('n.')} ORDER BY COALESCE(n.publish_at, n.created_at) DESC LIMIT 4`).bind(now),
    env.DB.prepare(`SELECT ${EVENT_CARD} FROM events e WHERE ${LIVE('e.')} AND (e.ends_at IS NULL OR e.ends_at > ?) ORDER BY e.starts_at LIMIT 4`).bind(now, now),
    env.DB.prepare(`SELECT ${GIFT_PUBLIC} FROM giftcodes c JOIN games g ON g.id = c.game_id
      WHERE ${LIVE('c.')} AND g.status = 'published' ORDER BY COALESCE(c.publish_at, c.created_at) DESC LIMIT 6`).bind(now),
    env.DB.prepare('SELECT key, value FROM site_settings WHERE is_public = 1'),
  ]);
  return publicJson({
    games: games.results.map(parseGame), news: news.results, events: events.results, giftcodes: codes.results,
    settings: Object.fromEntries(settings.results.map((r) => [r.key, r.value])),
  });
}

export async function settings({ env, site }) {
  const { results } = await env.DB.prepare('SELECT key, value FROM site_settings WHERE is_public = 1').all();
  return publicJson({ settings: Object.fromEntries(results.map((r) => [r.key, r.value])), site }, 300);
}

export async function listGames({ env, url: u }) {
  const p = u.searchParams;
  const { per, offset, page } = paging(p, 24);
  const where = ["status = 'published'"];
  const args = [];
  const q = str(p.get('q'), { field: 'q', max: 60 });
  if (q) { where.push("title LIKE ? ESCAPE '\\'"); args.push(like(q)); }
  const genre = str(p.get('genre'), { field: 'genre', max: 40 });
  if (genre) { where.push("(',' || lower(genres) || ',') LIKE ? ESCAPE '\\'"); args.push(like(',' + genre.toLowerCase() + ',')); }
  const platform = str(p.get('platform'), { field: 'platform', max: 20 });
  if (platform) { where.push("(',' || lower(platforms) || ',') LIKE ? ESCAPE '\\'"); args.push(like(',' + platform.toLowerCase() + ',')); }
  const rs = p.get('release');
  if (rs) { where.push('release_status = ?'); args.push(oneOf(rs, ['in_development', 'coming_soon', 'beta', 'released', 'discontinued'], 'release')); }
  if (p.get('featured') === '1') where.push('featured = 1');
  const w = where.join(' AND ');
  const [rows, count, genres] = await env.DB.batch([
    env.DB.prepare(`SELECT ${GAME_CARD} FROM games WHERE ${w} ORDER BY featured DESC, sort_order, id DESC LIMIT ? OFFSET ?`).bind(...args, per, offset),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM games WHERE ${w}`).bind(...args),
    env.DB.prepare("SELECT genres FROM games WHERE status = 'published'"),
  ]);
  const genreSet = [...new Set(genres.results.flatMap((g) => g.genres.split(',').map((s) => s.trim()).filter(Boolean)))].sort();
  return publicJson({ items: rows.results.map(parseGame), total: count.results[0].n, page, per, genres: genreSet });
}

export async function getGame({ env, params }) {
  const now = nowIso();
  const game = await env.DB.prepare(`SELECT ${GAME_PUBLIC} FROM games WHERE slug = ? AND status = 'published'`).bind(params.slug).first();
  if (!game) fail(404, 'not_found');
  const [news, events, codes, help] = await env.DB.batch([
    env.DB.prepare(`SELECT ${NEWS_CARD} FROM news n WHERE n.game_id = ? AND ${LIVE('n.')} ORDER BY COALESCE(n.publish_at, n.created_at) DESC LIMIT 6`).bind(game.id, now),
    env.DB.prepare(`SELECT ${EVENT_CARD} FROM events e WHERE e.game_id = ? AND ${LIVE('e.')} ORDER BY e.starts_at DESC LIMIT 6`).bind(game.id, now),
    env.DB.prepare(`SELECT ${GIFT_PUBLIC} FROM giftcodes c JOIN games g ON g.id = c.game_id WHERE c.game_id = ? AND ${LIVE('c.')}
      ORDER BY COALESCE(c.publish_at, c.created_at) DESC LIMIT 10`).bind(game.id, now),
    env.DB.prepare(`SELECT id, slug, title_en, title_vi FROM help_articles WHERE game_id = ? AND status = 'published' ORDER BY sort_order LIMIT 10`).bind(game.id),
  ]);
  return publicJson({ game: parseGame(game), news: news.results, events: events.results, giftcodes: codes.results, help: help.results });
}

export async function listNews({ env, url: u }) {
  const p = u.searchParams;
  const { per, offset, page } = paging(p, 12);
  const now = nowIso();
  const where = [LIVE('n.')];
  const args = [now];
  const cat = p.get('category');
  if (cat) { where.push('n.category = ?'); args.push(oneOf(cat, NEWS_CATEGORIES, 'category')); }
  const q = str(p.get('q'), { field: 'q', max: 80 });
  if (q) { where.push("(n.title_en LIKE ? ESCAPE '\\' OR n.title_vi LIKE ? ESCAPE '\\' OR n.summary_en LIKE ? ESCAPE '\\' OR n.summary_vi LIKE ? ESCAPE '\\')"); args.push(like(q), like(q), like(q), like(q)); }
  if (p.get('featured') === '1') where.push('n.featured = 1');
  const game = p.get('game');
  if (game) { where.push('g.slug = ?'); args.push(str(game, { max: 80 })); }
  const w = where.join(' AND ');
  const [rows, count] = await env.DB.batch([
    env.DB.prepare(`SELECT ${NEWS_CARD}, g.title AS game_title FROM news n LEFT JOIN games g ON g.id = n.game_id
      WHERE ${w} ORDER BY n.featured DESC, COALESCE(n.publish_at, n.created_at) DESC LIMIT ? OFFSET ?`).bind(...args, per, offset),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM news n LEFT JOIN games g ON g.id = n.game_id WHERE ${w}`).bind(...args),
  ]);
  return publicJson({ items: rows.results, total: count.results[0].n, page, per });
}

export async function getNews({ env, params }) {
  const row = await env.DB.prepare(
    `SELECT n.*, g.title AS game_title, g.slug AS game_slug FROM news n LEFT JOIN games g ON g.id = n.game_id
      WHERE n.slug = ? AND ${LIVE('n.')}`
  ).bind(params.slug, nowIso()).first();
  if (!row) fail(404, 'not_found');
  return publicJson({ item: row });
}

export async function listEvents({ env, url: u }) {
  const p = u.searchParams;
  const { per, offset, page } = paging(p, 12);
  const now = nowIso();
  const where = [LIVE('e.')];
  const args = [now];
  const when = p.get('when') || 'all';
  if (when === 'current') { where.push('(e.starts_at IS NULL OR e.starts_at <= ?) AND (e.ends_at IS NULL OR e.ends_at > ?)'); args.push(now, now); }
  else if (when === 'upcoming') { where.push('e.starts_at > ?'); args.push(now); }
  else if (when === 'past') { where.push('e.ends_at <= ?'); args.push(now); }
  const type = p.get('type');
  if (type) { where.push('e.event_type = ?'); args.push(oneOf(type, EVENT_TYPES, 'type')); }
  const w = where.join(' AND ');
  const [rows, count] = await env.DB.batch([
    env.DB.prepare(`SELECT ${EVENT_CARD}, g.title AS game_title FROM events e LEFT JOIN games g ON g.id = e.game_id
      WHERE ${w} ORDER BY e.starts_at DESC LIMIT ? OFFSET ?`).bind(...args, per, offset),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM events e WHERE ${w}`).bind(...args),
  ]);
  return publicJson({ items: rows.results, total: count.results[0].n, page, per });
}

export async function getEvent({ env, params }) {
  const row = await env.DB.prepare(
    `SELECT e.*, g.title AS game_title, g.slug AS game_slug FROM events e LEFT JOIN games g ON g.id = e.game_id
      WHERE e.slug = ? AND ${LIVE('e.')}`
  ).bind(params.slug, nowIso()).first();
  if (!row) fail(404, 'not_found');
  return publicJson({ item: row });
}

/** Only published (or due-scheduled) shared codes of published games are ever returned here. */
export async function listGiftcodes({ env, url: u }) {
  const p = u.searchParams;
  const { per, offset, page } = paging(p, 30);
  const now = nowIso();
  const where = [LIVE('c.'), "g.status = 'published'"];
  const args = [now];
  const game = p.get('game');
  if (game) { where.push('g.slug = ?'); args.push(str(game, { max: 80 })); }
  const w = where.join(' AND ');
  const [rows, count] = await env.DB.batch([
    env.DB.prepare(`SELECT ${GIFT_PUBLIC} FROM giftcodes c JOIN games g ON g.id = c.game_id
      WHERE ${w} ORDER BY COALESCE(c.publish_at, c.created_at) DESC LIMIT ? OFFSET ?`).bind(...args, per, offset),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM giftcodes c JOIN games g ON g.id = c.game_id WHERE ${w}`).bind(...args),
  ]);
  return publicJson({ items: rows.results, total: count.results[0].n, page, per }, 30);
}

export async function listHelp({ env, url: u }) {
  const p = u.searchParams;
  const where = ["a.status = 'published'"];
  const args = [];
  const q = str(p.get('q'), { field: 'q', max: 80 });
  if (q) { where.push("(a.title_en LIKE ?1 ESCAPE '\\' OR a.title_vi LIKE ?1 ESCAPE '\\' OR a.body_en LIKE ?1 ESCAPE '\\' OR a.body_vi LIKE ?1 ESCAPE '\\')"); args.push(like(q)); }
  const n = () => `?${args.length + 1}`;
  const cat = p.get('category');
  if (cat) { where.push(`c.slug = ${n()}`); args.push(str(cat, { max: 80 })); }
  if (p.get('faq') === '1') where.push('a.is_faq = 1');
  const [rows, cats] = await env.DB.batch([
    env.DB.prepare(`SELECT a.id, a.slug, a.is_faq, a.title_en, a.title_vi, a.body_en, a.body_vi, c.slug AS category, g.title AS game_title
      FROM help_articles a LEFT JOIN help_categories c ON c.id = a.category_id LEFT JOIN games g ON g.id = a.game_id
      WHERE ${where.join(' AND ')} ORDER BY c.sort_order, a.sort_order, a.id LIMIT 100`).bind(...args),
    env.DB.prepare(`SELECT c.slug, c.name_en, c.name_vi, (SELECT COUNT(*) FROM help_articles a WHERE a.category_id = c.id AND a.status = 'published') AS count
      FROM help_categories c ORDER BY c.sort_order`),
  ]);
  return publicJson({ items: rows.results, categories: cats.results }, 120);
}

export async function getHelp({ env, params }) {
  const row = await env.DB.prepare(
    `SELECT a.*, c.slug AS category, c.name_en AS category_en, c.name_vi AS category_vi FROM help_articles a
     LEFT JOIN help_categories c ON c.id = a.category_id WHERE a.slug = ? AND a.status = 'published'`
  ).bind(params.slug).first();
  if (!row) fail(404, 'not_found');
  return publicJson({ item: row }, 120);
}

// ───────────── Admin CMS (generic, whitelisted fields) ─────────────

const T = (max = 200, required = false) => ({ t: 'text', max, required });
const M = (max = 20000) => ({ t: 'multiline', max });
const U = { t: 'url' };
const E = (values, def) => ({ t: 'enum', values, def });
const I = { t: 'int' };
const B = { t: 'bool' };
const D = { t: 'date' };
const FK = (table) => ({ t: 'fk', table });

// Content is bilingual: Vietnamese (*_vi) and English (*_en). Each item needs a title in at least one
// language (`titlePair`); the website shows the visitor's language and falls back to the other one.
export const ENTITIES = {
  games: {
    table: 'games', titleField: 'title', listCols: 'id, slug, title, status, release_status, featured, is_new, sort_order, updated_at',
    search: ['title'],
    fields: {
      title: T(80, true), slug: { t: 'slug' }, logo_url: U, banner_url: U, cover_url: U,
      description_vi: M(), description_en: M(), genres: T(200), platforms: T(100),
      release_status: E(['in_development', 'coming_soon', 'beta', 'released', 'discontinued'], 'in_development'),
      screenshots: { t: 'urls' }, trailer_url: U, version: T(40), download_links: { t: 'links' }, play_url: U,
      featured: B, is_new: B, sort_order: I, status: E(['draft', 'published', 'hidden', 'archived'], 'draft'),
    },
  },
  news: {
    table: 'news', titleField: 'title_en', titlePair: ['title_vi', 'title_en'],
    listCols: 'id, slug, title_vi, title_en, category, featured, status, publish_at, game_id, updated_at',
    search: ['title_en', 'title_vi'],
    fields: {
      title_vi: T(160), title_en: T(160), slug: { t: 'slug' }, game_id: FK('games'),
      category: E(NEWS_CATEGORIES, 'announcement'), featured: B,
      summary_vi: M(400), summary_en: M(400), body_vi: M(), body_en: M(), image_url: U,
      status: E(['draft', 'scheduled', 'published', 'archived'], 'draft'), publish_at: D,
    },
  },
  events: {
    table: 'events', titleField: 'title_en', titlePair: ['title_vi', 'title_en'],
    listCols: 'id, slug, title_vi, title_en, event_type, status, starts_at, ends_at, game_id, updated_at',
    search: ['title_en', 'title_vi'],
    fields: {
      title_vi: T(160), title_en: T(160), slug: { t: 'slug' }, game_id: FK('games'), event_type: E(EVENT_TYPES, 'publisher'),
      description_vi: M(), description_en: M(), rules_vi: M(), rules_en: M(), how_to_vi: M(), how_to_en: M(),
      rewards_vi: M(4000), rewards_en: M(4000), banner_url: U, starts_at: D, ends_at: D,
      status: E(['draft', 'scheduled', 'published', 'archived'], 'draft'), publish_at: D,
    },
  },
  giftcodes: {
    table: 'giftcodes', titleField: 'title_en', titlePair: ['title_vi', 'title_en'],
    listCols: 'id, game_id, code, title_vi, title_en, status, publish_at, expires_at, updated_at',
    search: ['title_en', 'title_vi', 'code'],
    fields: {
      game_id: { ...FK('games'), required: true }, code: { t: 'code' }, title_vi: T(120), title_en: T(120),
      description_vi: M(1000), description_en: M(1000), instructions_vi: M(2000), instructions_en: M(2000),
      status: E(['draft', 'scheduled', 'published', 'hidden', 'archived'], 'draft'), publish_at: D, expires_at: D,
    },
  },
  help_articles: {
    table: 'help_articles', titleField: 'title_en', titlePair: ['title_vi', 'title_en'],
    listCols: 'id, slug, title_vi, title_en, status, is_faq, category_id, game_id, sort_order, updated_at',
    search: ['title_en', 'title_vi'],
    fields: {
      title_vi: T(160), title_en: T(160), slug: { t: 'slug' }, category_id: FK('help_categories'), game_id: FK('games'),
      is_faq: B, body_vi: M(), body_en: M(), status: E(['draft', 'published', 'archived'], 'draft'), sort_order: I,
    },
  },
  help_categories: {
    table: 'help_categories', titleField: 'name_en', titlePair: ['name_vi', 'name_en'],
    listCols: 'id, slug, name_vi, name_en, sort_order, updated_at',
    search: ['name_en', 'name_vi'],
    fields: { name_vi: T(80), name_en: T(80), slug: { t: 'slug' }, sort_order: I },
  },
};

async function coerce(env, ent, body, existing) {
  const out = {};
  // A title is needed in at least one language (checked first so the error points at the title).
  if (ent.titlePair) {
    const filled = (k) => String(Object.prototype.hasOwnProperty.call(body, k) ? (body[k] ?? '') : (existing?.[k] ?? '')).trim();
    if (!ent.titlePair.some(filled)) fail(400, 'field_required', { field: ent.titlePair[0] });
  }
  for (const [name, f] of Object.entries(ent.fields)) {
    const has = Object.prototype.hasOwnProperty.call(body, name);
    if (!has && existing) continue;
    const v = body[name];
    switch (f.t) {
      case 'text': out[name] = str(v, { field: name, max: f.max, required: f.required }); break;
      case 'multiline': out[name] = str(v, { field: name, max: f.max, multiline: true }); break;
      case 'url': out[name] = url(v, name); break;
      case 'enum': out[name] = oneOf(v, f.values, name, f.def); break;
      case 'int': out[name] = v === '' || v === undefined || v === null ? 0 : Math.trunc(Number(v)) || 0; break;
      case 'bool': out[name] = v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0; break;
      case 'date': out[name] = optDate(v, name); break;
      case 'slug': {
        const titles = [...(ent.titlePair || [ent.titleField])].reverse(); // English title first for readable URLs
        const source = v || titles.map((k) => body[k]).find((x) => typeof x === 'string' && x.trim())
          || titles.map((k) => existing?.[k]).find(Boolean) || '';
        const s = slugify(source);
        if (!s) fail(400, 'field_required', { field: 'slug' });
        out[name] = s; break;
      }
      case 'code': {
        // Codes are pasted from the game's own admin tool; keep them verbatim apart from whitespace.
        const s = str(v, { field: name, required: true, max: 64 });
        if (!/^[A-Za-z0-9_\-]+$/.test(s)) fail(400, 'invalid_giftcode', { field: name });
        out[name] = s; break;
      }
      case 'fk': {
        const id = optInt(v, name);
        if (f.required && !id) fail(400, 'field_required', { field: name });
        if (id && !(await env.DB.prepare(`SELECT 1 FROM ${f.table} WHERE id = ?`).bind(id).first())) fail(400, 'invalid_field', { field: name });
        out[name] = id; break;
      }
      case 'urls': {
        const list = Array.isArray(v) ? v : String(v || '').split('\n');
        out[name] = JSON.stringify(list.map((x) => String(x).trim()).filter(Boolean).slice(0, 12).map((x) => url(x, name)));
        break;
      }
      case 'links': {
        const obj = v && typeof v === 'object' ? v : {};
        const clean = {};
        for (const k of ['ios', 'android', 'pc', 'web']) { const x = url(obj[k], `${name}.${k}`); if (x) clean[k] = x; }
        out[name] = JSON.stringify(clean); break;
      }
      default: break;
    }
  }
  if (('status' in out) && out.status === 'scheduled' && !(out.publish_at ?? existing?.publish_at)) fail(400, 'publish_at_required', { field: 'publish_at' });
  if (ent.table === 'events' && (out.starts_at ?? existing?.starts_at) && (out.ends_at ?? existing?.ends_at)
    && (out.ends_at ?? existing.ends_at) < (out.starts_at ?? existing.starts_at)) fail(400, 'end_before_start', { field: 'ends_at' });
  if (out.status === 'published' && 'publish_at' in ent.fields && !(out.publish_at ?? existing?.publish_at)) out.publish_at = nowIso();
  return out;
}

const entity = (name) => ENTITIES[name] || fail(404, 'not_found');

export async function adminList({ env, auth, params, url: u }) {
  requireRole(auth, 'admin');
  const ent = entity(params.entity);
  const p = u.searchParams;
  const { per, offset, page } = paging(p, 50);
  const where = [];
  const args = [];
  const q = str(p.get('q'), { max: 80 });
  if (q) { where.push('(' + ent.search.map((c) => `${c} LIKE ? ESCAPE '\\'`).join(' OR ') + ')'); ent.search.forEach(() => args.push(like(q))); }
  const status = p.get('status');
  if (status && ent.fields.status) { where.push('status = ?'); args.push(oneOf(status, ent.fields.status.values, 'status')); }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [rows, count] = await env.DB.batch([
    env.DB.prepare(`SELECT ${ent.listCols} FROM ${ent.table} ${w} ORDER BY id DESC LIMIT ? OFFSET ?`).bind(...args, per, offset),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM ${ent.table} ${w}`).bind(...args),
  ]);
  return json({ items: rows.results, total: count.results[0].n, page, per });
}

export async function adminGet({ env, auth, params }) {
  requireRole(auth, 'admin');
  const ent = entity(params.entity);
  const row = await env.DB.prepare(`SELECT * FROM ${ent.table} WHERE id = ?`).bind(Number(params.id)).first();
  if (!row) fail(404, 'not_found');
  return json({ item: ent.table === 'games' ? parseGame(row) : row });
}

function constraintError(e) {
  const msg = String(e?.message || e);
  if (msg.includes('UNIQUE')) fail(409, msg.includes('code') ? 'giftcode_duplicate' : 'slug_taken');
  if (msg.includes('FOREIGN KEY')) fail(409, 'in_use');
  throw e;
}

export async function adminCreate({ request, env, auth, params }) {
  requireRole(auth, 'admin');
  const ent = entity(params.entity);
  const data = await coerce(env, ent, await readJson(request, 128 * 1024));
  const now = nowIso();
  data.created_at = now; data.updated_at = now;
  if (ent.table === 'giftcodes') data.created_by = auth.user.id;
  const cols = Object.keys(data);
  let row;
  try {
    row = await env.DB.prepare(`INSERT INTO ${ent.table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) RETURNING id`)
      .bind(...cols.map((c) => data[c])).first();
  } catch (e) { constraintError(e); }
  await audit(env, request, auth.user.id, `${params.entity}.create`, `${params.entity}:${row.id}`, data.status ? `status:${data.status}` : '');
  return json({ id: row.id }, 201);
}

export async function adminUpdate({ request, env, auth, params }) {
  requireRole(auth, 'admin');
  const ent = entity(params.entity);
  const id = Number(params.id);
  const existing = await env.DB.prepare(`SELECT * FROM ${ent.table} WHERE id = ?`).bind(id).first();
  if (!existing) fail(404, 'not_found');
  const data = await coerce(env, ent, await readJson(request, 128 * 1024), existing);
  data.updated_at = nowIso();
  const cols = Object.keys(data);
  try {
    await env.DB.prepare(`UPDATE ${ent.table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`).bind(...cols.map((c) => data[c]), id).run();
  } catch (e) { constraintError(e); }
  const changed = data.status && data.status !== existing.status ? `status:${existing.status}->${data.status}` : '';
  await audit(env, request, auth.user.id, `${params.entity}.update`, `${params.entity}:${id}`, changed);
  return json({ ok: true });
}

export async function adminDelete({ request, env, auth, params }) {
  requireRole(auth, 'admin');
  requireRecentReauth(auth);
  const ent = entity(params.entity);
  const id = Number(params.id);
  try {
    const r = await env.DB.prepare(`DELETE FROM ${ent.table} WHERE id = ?`).bind(id).run();
    if (!r.meta?.changes) fail(404, 'not_found');
  } catch (e) { if (e?.status) throw e; constraintError(e); }
  await audit(env, request, auth.user.id, `${params.entity}.delete`, `${params.entity}:${id}`);
  return json({ ok: true });
}

export async function adminOptions({ env, auth }) {
  requireRole(auth, 'support');
  const [games, cats] = await env.DB.batch([
    env.DB.prepare('SELECT id, title, status FROM games ORDER BY title'),
    env.DB.prepare('SELECT id, name_en, name_vi FROM help_categories ORDER BY sort_order'),
  ]);
  return json({ games: games.results, help_categories: cats.results });
}
