import { t, lang, formatDate, formatDateTime, formatNumber } from '../i18n.js';
import { html, raw, ic, api, field, onSubmit, toast, emptyState, confirmDialog, errorText, modal, pager, safeUrl } from '../ui.js';
import { state, setTitle, navigate, refreshUser } from '../app.js';

// Base path: '' on admin.unisoftgo.com, '/admin' when both sites run on one host (local dev).
let A = '/admin';

const RANK = { support: 1, moderator: 2, admin: 3, owner: 4 };
const can = (min) => state.user?.role && RANK[state.user.role] >= RANK[min];

const MODULES = [
  ['dashboard', 'dashboard', 'support'],
  ['games', 'gamepad', 'admin'],
  ['news', 'news', 'admin'],
  ['events', 'calendar', 'admin'],
  ['giftcodes', 'gift', 'admin'],
  ['help_articles', 'book', 'admin'],
  ['help_categories', 'list', 'admin'],
  ['settings', 'settings', 'admin'],
  ['staff', 'shield', 'admin'],
  ['audit', 'history', 'admin'],
  ['me', 'user', 'support'],
];

const NEWS_CATS = ['announcement', 'update', 'patch_notes', 'maintenance', 'developer'];
const EVENT_TYPES = ['publisher', 'game', 'seasonal', 'community', 'maintenance'];
const PLATFORMS = ['ios', 'android', 'pc', 'web'];

/**
 * Form layout per content type (the server re-validates everything against its own whitelist).
 *  i18n    → bilingual fields, entered in a Vietnamese / English tab (name_vi + name_en).
 *  info    → main details; publish → status & schedule; media → images & links.
 * Field spec: [name, type, required?]. Types: text, textarea(rows), select list, bool, number, datetime, url, image,
 * lines, game, category, platforms, slug.
 */
const SPEC = {
  games: {
    i18n: [['description', 'textarea', 0, 8]],
    info: [['title', 'text', 1], ['slug', 'slug'], ['release_status', ['in_development', 'coming_soon', 'beta', 'released', 'discontinued']],
      ['genres', 'text'], ['platforms', 'platforms'], ['version', 'text']],
    publish: [['status', ['draft', 'published', 'hidden', 'archived']], ['featured', 'bool'], ['is_new', 'bool'], ['sort_order', 'number']],
    media: [['logo_url', 'image'], ['cover_url', 'image'], ['banner_url', 'image'], ['screenshots', 'lines'], ['trailer_url', 'url'], ['play_url', 'url'],
      ['download_links.ios', 'url'], ['download_links.android', 'url'], ['download_links.pc', 'url'], ['download_links.web', 'url']],
  },
  news: {
    i18n: [['title', 'text', 1], ['summary', 'textarea', 0, 3], ['body', 'textarea', 0, 12]],
    info: [['category', NEWS_CATS], ['game_id', 'game'], ['slug', 'slug']],
    publish: [['status', ['draft', 'scheduled', 'published', 'archived']], ['publish_at', 'datetime'], ['featured', 'bool']],
    media: [['image_url', 'image']],
  },
  events: {
    i18n: [['title', 'text', 1], ['description', 'textarea', 0, 6], ['how_to', 'textarea', 0, 4], ['rules', 'textarea', 0, 4], ['rewards', 'textarea', 0, 4]],
    info: [['event_type', EVENT_TYPES], ['game_id', 'game'], ['starts_at', 'datetime'], ['ends_at', 'datetime'], ['slug', 'slug']],
    publish: [['status', ['draft', 'scheduled', 'published', 'archived']], ['publish_at', 'datetime']],
    media: [['banner_url', 'image']],
  },
  giftcodes: {
    info: [['game_id', 'game', 1], ['code', 'text', 1], ['expires_at', 'datetime']],
    i18n: [['title', 'text', 1], ['description', 'textarea', 0, 3], ['instructions', 'textarea', 0, 4]],
    publish: [['status', ['draft', 'scheduled', 'published', 'hidden', 'archived']], ['publish_at', 'datetime']],
  },
  help_articles: {
    i18n: [['title', 'text', 1], ['body', 'textarea', 0, 12]],
    info: [['category_id', 'category'], ['game_id', 'game'], ['is_faq', 'bool'], ['sort_order', 'number'], ['slug', 'slug']],
    publish: [['status', ['draft', 'published', 'archived']]],
  },
  help_categories: {
    i18n: [['name', 'text', 1]],
    info: [['slug', 'slug'], ['sort_order', 'number']],
  },
};
const SECTION_ORDER = { giftcodes: ['info', 'i18n', 'publish'] };
const DEFAULT_ORDER = ['i18n', 'info', 'publish', 'media'];
const allFields = (entity) => Object.values(SPEC[entity]).flat();
const hasStatus = (entity) => allFields(entity).find(([k]) => k === 'status');

const LIST_COLS = {
  games: ['title', 'status', 'release_status', 'featured'],
  news: ['title', 'category', 'status', 'featured', 'publish_at'],
  events: ['title', 'event_type', 'status', 'starts_at', 'ends_at'],
  giftcodes: ['code', 'title', 'status', 'expires_at'],
  help_articles: ['title', 'status', 'is_faq'],
  help_categories: ['name', 'sort_order'],
};

const label = (k) => t(`admin.f.${k.replace('.', '_')}`);
const toLocalInput = (iso) => { if (!iso) return ''; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const statusBadge = (s) => html`<span class="badge status-${s}">${t(`admin.status.${s}`)}</span>`;
/** Title of a bilingual row in the panel language, falling back to the other language. */
const both = (row, base) => (lang() === 'en' ? row[`${base}_en`] || row[`${base}_vi`] : row[`${base}_vi`] || row[`${base}_en`]) || row[base] || '';
const slugify = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0111/gi, 'd')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

export async function admin({ main }) {
  await refreshUser();
  const login = state.site?.mode === 'admin' ? '/login' : '/admin/login';
  if (!state.user) return navigate(`${login}?next=${encodeURIComponent(location.pathname)}`, { replace: true });
  A = state.site?.mode === 'admin' ? '' : '/admin';
  const parts = location.pathname.split('/').filter(Boolean).slice(A ? 1 : 0);
  const mod = parts[0] || 'dashboard';
  const allowed = MODULES.filter(([, , min]) => can(min));
  const current = allowed.find(([m]) => m === mod);
  setTitle(`${t('nav.admin')} · ${t(`admin.m.${mod}`)}`);
  main.innerHTML = html`<div class="admin-wrap">
    <aside class="admin-side card"><div class="admin-who"><span class="badge">${t(`roles.${state.user.role}`)}</span><strong>${state.user.display_name}</strong><span class="muted small">@${state.user.username}</span></div>
      <nav aria-label="${t('nav.admin')}">${allowed.map(([m, i]) => html`<a href="${A}/${m}" data-link class="${m === mod ? 'on' : ''}" ${raw(m === mod ? 'aria-current="page"' : '')}>${ic(i, { size: 18 })}<span>${t(`admin.m.${m}`)}</span></a>`)}</nav></aside>
    <section class="admin-main" data-admin-main>${current ? '' : emptyState(t('errors.forbidden'), '', 'lock')}</section></div>`;
  if (!current) return;
  const el = main.querySelector('[data-admin-main]');
  const handlers = { dashboard, staff, audit, settings, me };
  if (handlers[mod]) return handlers[mod](el, parts.slice(1));
  return parts[1] ? contentForm(el, mod, parts[1]) : contentList(el, mod);
}

const head = (title, actions = '', sub = '') => html`<div class="admin-head"><div><h1>${title}</h1>${sub ? html`<p class="muted small">${sub}</p>` : ''}</div><div class="admin-actions">${actions}</div></div>`;

// ───────────── Dashboard (real counts only) ─────────────
async function dashboard(el) {
  const { stats } = await api('admin/dashboard');
  const tile = (k, i, href) => html`<a class="stat card" href="${href}" data-link><span class="tile-ico sky">${ic(i)}</span><span class="stat-n">${formatNumber(stats[k])}</span><span class="muted small">${t(`admin.stats.${k}`)}</span></a>`;
  const quick = (m, i) => can('admin') ? html`<a class="quick-new card" href="${A}/${m}/new" data-link><span class="tile-ico violet">${ic(i)}</span><span><strong>${t(`admin.quick.${m}`)}</strong></span>${ic('plus', { size: 18 })}</a>` : '';
  el.innerHTML = html`${head(t('admin.m.dashboard'), '', t('admin.host_note'))}
    <h2 class="h-sub">${t('admin.quick_title')}</h2>
    <div class="quick-new-grid">${quick('news', 'news')}${quick('giftcodes', 'gift')}${quick('events', 'calendar')}${quick('games', 'gamepad')}${quick('help_articles', 'book')}</div>
    <h2 class="h-sub">${t('admin.stats_title')}</h2>
    <div class="stat-grid">
    ${tile('games', 'gamepad', `${A}/games`)}${tile('news', 'news', `${A}/news`)}${tile('news_drafts', 'edit', `${A}/news?status=draft`)}${tile('events', 'calendar', `${A}/events`)}
    ${tile('giftcodes', 'gift', `${A}/giftcodes`)}${tile('help', 'book', `${A}/help_articles`)}${tile('staff', 'shield', `${A}/staff`)}
  </div><p class="muted small">${t('admin.stats_note')}</p>`;
}

// ───────────── Generic CMS: list ─────────────
async function contentList(el, entity) {
  const qp = new URLSearchParams(location.search);
  const [data, opts] = await Promise.all([api(`admin/content/${entity}?${qp}`), api('admin/options')]);
  const gameName = Object.fromEntries(opts.games.map((g) => [g.id, g.title]));
  const statuses = hasStatus(entity)?.[1];
  const showGame = entity !== 'games' && entity !== 'help_categories';
  const editHref = (r) => `${A}/${entity}/${r.id}`;
  const cell = (row, c) => {
    const v = row[c];
    if (c === 'title' || c === 'name') {
      const text = both(row, c) || '—';
      const missing = entity !== 'games' && (!row[`${c}_vi`] || !row[`${c}_en`]);
      return html`<a href="${editHref(row)}" data-link class="row-title">${text}</a>${missing ? html` <span class="badge badge-muted" title="${t('admin.missing_lang_hint')}">${row[`${c}_vi`] ? 'VI' : 'EN'}</span>` : ''}`;
    }
    if (c === 'status') return statusBadge(v);
    if (/_at$/.test(c)) return v ? formatDateTime(v) : '—';
    if (c === 'featured' || c === 'is_faq') return v ? ic('check', { size: 16 }) : '';
    if (c === 'code') return html`<code translate="no">${v}</code>`;
    if (c === 'release_status') return t(`release.${v}`);
    if (c === 'category') return t(`news_cat.${v}`);
    if (c === 'event_type') return t(`event_type.${v}`);
    return v ?? '';
  };
  el.innerHTML = html`${head(t(`admin.m.${entity}`), html`<a class="btn btn-primary" href="${A}/${entity}/new" data-link>${ic('plus', { size: 18 })} ${t('admin.new')}</a>`)}
    ${entity === 'giftcodes' ? html`<div class="notice card small">${ic('info', { size: 18 })}<p>${t('admin.giftcode_rule')}</p></div>` : ''}
    <form class="filters card" data-filter><div class="search-box">${ic('search', { size: 18 })}<input type="search" name="q" value="${qp.get('q') || ''}" placeholder="${t('common.search')}" aria-label="${t('common.search')}"></div>
      ${Array.isArray(statuses) ? html`<select name="status" aria-label="${t('admin.f.status')}"><option value="">${t('common.all')}</option>${statuses.map((s) => html`<option value="${s}" ${raw(qp.get('status') === s ? 'selected' : '')}>${t(`admin.status.${s}`)}</option>`)}</select>` : ''}
      <button class="btn btn-ghost" type="submit">${t('common.apply')}</button></form>
    ${data.items.length ? html`<div class="table-wrap card"><table class="table"><thead><tr>${LIST_COLS[entity].map((c) => html`<th>${label(c)}</th>`)}${showGame ? html`<th>${label('game_id')}</th>` : ''}<th></th></tr></thead>
      <tbody>${data.items.map((r) => html`<tr>${LIST_COLS[entity].map((c) => html`<td>${cell(r, c)}</td>`)}${showGame ? html`<td>${gameName[r.game_id] || '—'}</td>` : ''}
        <td class="row-actions"><a class="btn btn-ghost btn-sm" href="${editHref(r)}" data-link>${ic('edit', { size: 16 })} ${t('common.edit')}</a></td></tr>`)}</tbody></table></div>`
      : emptyState(t('admin.empty'), t('admin.empty_hint'), 'list')}
    ${pager(data.page, data.per, data.total, location.pathname + location.search)}`;
  el.querySelector('[data-filter]').addEventListener('submit', (e) => {
    e.preventDefault();
    const p = new URLSearchParams();
    for (const [k, v] of new FormData(e.target)) if (v) p.set(k, v);
    navigate(`${A}/${entity}${p.toString() ? '?' + p : ''}`);
  });
}

// ───────────── Generic CMS: create / edit ─────────────
async function contentForm(el, entity, id) {
  const isNew = id === 'new';
  const spec = SPEC[entity];
  if (!spec) return void (el.innerHTML = emptyState(t('errors.not_found_title'), '', 'flag'));
  const [opts, item] = await Promise.all([api('admin/options'), isNew ? null : api(`admin/content/${entity}/${id}`).then((r) => r.item)]);
  const val = (k) => {
    if (!item) return '';
    if (k.startsWith('download_links.')) return item.download_links?.[k.split('.')[1]] || '';
    if (k === 'screenshots') return (item.screenshots || []).join('\n');
    return item[k] ?? '';
  };
  const optLabel = (k, v) => (k === 'status' ? t(`admin.status.${v}`) : k === 'category' ? t(`news_cat.${v}`) : k === 'event_type' ? t(`event_type.${v}`) : t(`release.${v}`));

  const control = ([k, type, req, rows], { name = k, lbl = label(k), value = val(k), required = !!req } = {}) => {
    const common = { name, label: lbl, required, value };
    if (Array.isArray(type)) return field({ ...common, type: 'select', value: value || (isNew && k === 'status' ? 'draft' : value), options: type.map((v) => ({ value: v, label: optLabel(k, v) })) });
    if (type === 'game') return field({ ...common, type: 'select', options: [{ value: '', label: required ? t('admin.choose_game') : t('admin.no_game') }, ...opts.games.map((g) => ({ value: g.id, label: g.title }))] });
    if (type === 'category') return field({ ...common, type: 'select', options: [{ value: '', label: '—' }, ...opts.help_categories.map((c) => ({ value: c.id, label: both(c, 'name') }))] });
    if (type === 'bool') return html`<div class="field-check">${field({ ...common, type: 'checkbox', value: !!value })}<p class="hint">${t(`admin.hint_bool.${k}`)}</p></div>`;
    if (type === 'textarea') return html`<div class="span-2">${field({ ...common, type: 'textarea', rows: rows || 5 })}</div>`;
    if (type === 'lines') return html`<div class="span-2">${field({ ...common, type: 'textarea', rows: 3, hint: t('admin.hint_lines') })}</div>`;
    if (type === 'datetime') return field({ ...common, type: 'datetime-local', value: toLocalInput(value), hint: t(`admin.hint_dt.${k}`) });
    if (type === 'number') return field({ ...common, type: 'number', hint: t('admin.hint_sort') });
    if (type === 'image') return html`<div class="field-img">${field({ ...common, type: 'url', placeholder: 'https://…', hint: t(`admin.hint_img.${k}`) })}<div class="img-preview" data-preview-for="${name}">${safeUrl(value) ? html`<img src="${safeUrl(value)}" alt="">` : ''}</div></div>`;
    if (type === 'url') return field({ ...common, type: 'url', placeholder: 'https://…' });
    if (type === 'platforms') {
      const on = String(value || '').toLowerCase().split(',').map((x) => x.trim());
      return html`<fieldset class="field check-group"><legend>${lbl}</legend><div class="check-row">${PLATFORMS.map((p) => html`<label class="check"><input type="checkbox" name="platform_${p}" ${raw(on.includes(p) ? 'checked' : '')}><span>${t(`platform.${p}`)}</span></label>`)}</div></fieldset>`;
    }
    if (type === 'slug') return field({ ...common, attrs: 'autocapitalize="none" spellcheck="false" data-slug', placeholder: t('admin.slug_auto'), hint: t('admin.hint_slug') });
    return field({ ...common, hint: k === 'code' ? t('admin.hint_code') : k === 'genres' ? t('admin.hint_genres') : '', attrs: k === 'code' ? 'autocapitalize="characters" spellcheck="false" translate="no"' : '' });
  };

  // Bilingual block: Vietnamese tab first (panel default language), English tab second.
  const langTabs = () => {
    const filled = (l) => spec.i18n.some(([k]) => String(val(`${k}_${l}`) || '').trim());
    const panel = (l) => html`<div class="tab-panel" data-tab-panel="${l}" ${raw(l === 'vi' ? '' : 'hidden')}><div class="form-grid">
      ${spec.i18n.map((f) => control(f, { name: `${f[0]}_${l}`, lbl: label(f[0]), value: val(`${f[0]}_${l}`), required: false }))}</div></div>`;
    return html`<div class="lang-tabs" role="tablist" aria-label="${t('common.language')}">
        ${['vi', 'en'].map((l) => html`<button type="button" role="tab" data-tab="${l}" aria-selected="${l === 'vi'}" class="${l === 'vi' ? 'on' : ''}">
          <span>${t(`admin.lang_${l}`)}</span><span class="dot ${filled(l) ? 'ok' : ''}" aria-hidden="true"></span></button>`)}
      </div><p class="hint">${t('admin.lang_hint')}</p>${panel('vi')}${panel('en')}`;
  };

  const section = (key) => {
    if (!spec[key]) return '';
    const body = key === 'i18n' ? langTabs() : html`<div class="form-grid">${spec[key].map((f) => control(f))}</div>`;
    return html`<section class="form-section card"><h2 class="form-section-title">${ic({ i18n: 'edit', info: 'info', publish: 'clock', media: 'sparkles' }[key], { size: 18 })} ${t(`admin.section.${key}`)}</h2>${body}</section>`;
  };

  const titleText = item ? (both(item, entity === 'help_categories' ? 'name' : 'title') || '') : '';
  el.innerHTML = html`<a class="back" href="${A}/${entity}" data-link>${ic('arrowLeft', { size: 18 })} ${t(`admin.m.${entity}`)}</a>
    ${head(isNew ? t('admin.create_title', { what: t(`admin.one.${entity}`) }) : titleText || t('admin.edit_title', { what: t(`admin.one.${entity}`) }),
      isNew ? '' : html`<button class="btn btn-danger btn-sm" type="button" data-delete>${ic('trash', { size: 16 })} ${t('common.delete')}</button>`,
      isNew ? '' : t('admin.edit_title', { what: t(`admin.one.${entity}`) }))}
    <form class="form admin-form" novalidate>
      ${(SECTION_ORDER[entity] || DEFAULT_ORDER).map(section)}
      <div class="form-actions sticky-actions card">
        <a class="btn btn-ghost" href="${A}/${entity}" data-link>${t('common.cancel')}</a>
        ${hasStatus(entity) ? html`<button class="btn btn-cyan" type="submit" data-publish>${ic('check', { size: 18 })} ${t('admin.save_publish')}</button>` : ''}
        <button class="btn btn-primary" type="submit">${t('common.save')}</button>
      </div></form>`;

  const form = el.querySelector('form');
  // Language tabs
  const showTab = (l) => {
    form.querySelectorAll('[data-tab]').forEach((b) => { const on = b.dataset.tab === l; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
    form.querySelectorAll('[data-tab-panel]').forEach((p) => { p.hidden = p.dataset.tabPanel !== l; });
  };
  form.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });
  form.addEventListener('reveal', (e) => showTab(e.target.dataset.tabPanel));
  // Filled-language dots update while typing
  form.addEventListener('input', (e) => {
    const p = e.target.closest('[data-tab-panel]');
    if (p) {
      const any = [...p.querySelectorAll('input,textarea')].some((x) => x.value.trim());
      form.querySelector(`[data-tab="${p.dataset.tabPanel}"] .dot`)?.classList.toggle('ok', any);
    }
    const pv = e.target.name && form.querySelector(`[data-preview-for="${CSS.escape(e.target.name)}"]`);
    if (pv) { const u = safeUrl(e.target.value.trim()); pv.innerHTML = u ? html`<img src="${u}" alt="">`.s : ''; }
  });
  // Slug follows the title until the slug is edited by hand
  const slugInput = form.querySelector('[data-slug]');
  if (slugInput) {
    let manual = !!slugInput.value;
    slugInput.addEventListener('input', () => { manual = !!slugInput.value; });
    const base = entity === 'games' ? ['title'] : entity === 'help_categories' ? ['name_en', 'name_vi'] : ['title_en', 'title_vi'];
    form.addEventListener('input', (e) => {
      if (manual || !base.includes(e.target.name)) return;
      const src = base.map((n) => form.elements[n]?.value.trim()).find(Boolean) || '';
      slugInput.value = slugify(src);
    });
  }
  // "Save & publish" sets the status before submitting
  let publishNow = false;
  form.querySelector('[data-publish]')?.addEventListener('click', () => { publishNow = true; });

  onSubmit(form, async (data) => {
    const body = {};
    for (const [k, type] of allFields(entity)) {
      if (type === 'platforms') { body.platforms = PLATFORMS.filter((p) => data[`platform_${p}`]).join(','); continue; }
      if (k.startsWith('download_links.')) { (body.download_links ||= {})[k.split('.')[1]] = data[k]; continue; }
      if (spec.i18n?.some(([b]) => b === k)) { body[`${k}_vi`] = data[`${k}_vi`]; body[`${k}_en`] = data[`${k}_en`]; continue; }
      let v = data[k];
      if (type === 'datetime') v = v ? new Date(v).toISOString() : '';
      body[k] = v;
    }
    if (publishNow) body.status = 'published';
    publishNow = false;
    const titleKey = entity === 'help_categories' ? 'name' : entity === 'games' ? null : 'title';
    if (titleKey && !String(body[`${titleKey}_vi`] || '').trim() && !String(body[`${titleKey}_en`] || '').trim()) {
      throw { data: { error: 'title_one_language', field: `${titleKey}_vi` } };
    }
    if (isNew) await api(`admin/content/${entity}`, { method: 'POST', body });
    else await api(`admin/content/${entity}/${id}`, { method: 'PUT', body });
    state.homeCache = null;
    toast(body.status === 'published' ? t('admin.published_ok') : t('common.saved'), 'success');
    navigate(`${A}/${entity}`);
  });
  el.querySelector('[data-delete]')?.addEventListener('click', async () => {
    if (!(await confirmDialog(t('common.delete'), t('admin.delete_confirm'), { danger: true, confirm: t('common.delete') }))) return;
    try { await api(`admin/content/${entity}/${id}`, { method: 'DELETE' }); state.homeCache = null; toast(t('admin.deleted'), 'success'); navigate(`${A}/${entity}`); }
    catch (e) { toast(errorText(e), 'error'); }
  });
}

// ───────────── Staff accounts ─────────────
async function staff(el) {
  const { items } = await api('admin/staff');
  const grantable = can('owner') ? ['admin', 'moderator', 'support'] : ['moderator', 'support'];
  const manageable = (s) => s.role !== 'owner' && s.uid !== state.user.uid && RANK[s.role] < RANK[state.user.role];
  el.innerHTML = html`${head(t('admin.m.staff'), '', t('admin.staff_sub'))}
    <div class="table-wrap card"><table class="table"><thead><tr><th>${t('fields.display_name')}</th><th>${t('fields.username')}</th><th>${t('admin.role')}</th><th>${t('admin.updated')}</th><th></th></tr></thead>
    <tbody>${items.map((s) => html`<tr><td><strong>${s.display_name}</strong></td><td>@${s.username}</td><td><span class="badge">${t(`roles.${s.role}`)}</span></td><td>${formatDate(s.updated_at)}</td>
      <td class="row-actions">${manageable(s) ? html`
        <select data-role="${s.uid}" aria-label="${t('admin.role')}">${grantable.map((r) => html`<option value="${r}" ${raw(r === s.role ? 'selected' : '')}>${t(`roles.${r}`)}</option>`)}</select>
        <button class="btn btn-ghost btn-sm" data-reset="${s.uid}" data-name="${s.username}">${ic('key', { size: 16 })} ${t('admin.reset_password')}</button>
        <button class="btn btn-danger btn-sm" data-revoke="${s.uid}" data-name="${s.username}">${t('admin.revoke')}</button>` : ''}</td></tr>`)}</tbody></table></div>
    <section class="card form-section"><h2 class="form-section-title">${ic('plus', { size: 18 })} ${t('admin.create_staff')}</h2>
      <form class="form" novalidate data-create><div class="form-grid">
        ${field({ name: 'display_name', label: t('fields.display_name'), required: true, max: 32 })}
        ${field({ name: 'username', label: t('fields.username'), required: true, max: 24, hint: t('hints.username'), attrs: 'autocapitalize="none" spellcheck="false" autocomplete="off"' })}
        ${field({ name: 'password', label: t('admin.temp_password'), type: 'password', required: true, hint: t('hints.password'), autocomplete: 'new-password' })}
        ${field({ name: 'role', label: t('admin.role'), type: 'select', value: 'moderator', options: grantable.map((r) => ({ value: r, label: t(`roles.${r}`) })) })}
      </div><p class="hint">${t('admin.create_staff_hint')}</p><div class="form-actions"><button class="btn btn-primary" type="submit">${ic('plus', { size: 18 })} ${t('admin.create_staff')}</button></div></form></section>
    <section class="card"><h2 class="h-sub">${t('admin.roles_title')}</h2><ul class="role-help small">${['owner', 'admin', 'moderator', 'support'].map((r) => html`<li><strong>${t(`roles.${r}`)}</strong> — ${t(`admin.role_help.${r}`)}</li>`)}</ul></section>`;
  onSubmit(el.querySelector('[data-create]'), async (data) => {
    await api('admin/staff', { method: 'POST', body: data });
    toast(t('admin.staff_created'), 'success'); navigate(`${A}/staff`, { replace: true });
  });
  el.addEventListener('change', async (e) => {
    const sel = e.target.closest('[data-role]'); if (!sel) return;
    try { await api(`admin/staff/${sel.dataset.role}`, { method: 'POST', body: { role: sel.value } }); toast(t('common.saved'), 'success'); }
    catch (err) { toast(errorText(err), 'error'); navigate(`${A}/staff`, { replace: true }); }
  });
  el.addEventListener('click', async (e) => {
    const rv = e.target.closest('[data-revoke]');
    if (rv) {
      if (!(await confirmDialog(t('admin.revoke'), t('admin.revoke_confirm', { name: rv.dataset.name }), { danger: true }))) return;
      try { await api(`admin/staff/${rv.dataset.revoke}`, { method: 'POST', body: { role: 'none' } }); navigate(`${A}/staff`, { replace: true }); }
      catch (err) { toast(errorText(err), 'error'); }
      return;
    }
    const rs = e.target.closest('[data-reset]');
    if (rs) {
      const ok = await modal({
        title: t('admin.reset_password'),
        body: html`<p class="muted small">${t('admin.reset_hint', { name: rs.dataset.name })}</p><form>${field({ name: 'password', label: t('admin.temp_password'), type: 'password', required: true, autocomplete: 'new-password', hint: t('hints.password') })}</form>`,
        actions: [{ label: t('common.cancel'), value: false }, {
          label: t('common.save'), kind: 'btn-primary',
          handler: async (w) => {
            try { await api(`admin/staff/${rs.dataset.reset}/password`, { method: 'POST', body: { password: w.querySelector('input').value } }); return true; }
            catch (err) { toast(errorText(err), 'error'); return false; }
          },
        }],
      });
      if (ok) toast(t('common.saved'), 'success');
    }
  });
}

// ───────────── My account (change own password) ─────────────
async function me(el) {
  const u = state.user;
  el.innerHTML = html`${head(t('admin.m.me'))}
    <section class="card"><dl class="kv"><div><dt>${t('fields.display_name')}</dt><dd>${u.display_name}</dd></div><div><dt>${t('fields.username')}</dt><dd>@${u.username}</dd></div>
      <div><dt>${t('admin.role')}</dt><dd>${t(`roles.${u.role}`)}</dd></div></dl></section>
    <section class="card form-section"><h2 class="form-section-title">${ic('key', { size: 18 })} ${t('admin.change_password')}</h2>
      <form class="form" novalidate><div class="form-grid">
        ${field({ name: 'current_password', label: t('fields.current_password'), type: 'password', required: true, autocomplete: 'current-password' })}
        ${field({ name: 'new_password', label: t('fields.new_password'), type: 'password', required: true, autocomplete: 'new-password', hint: t('hints.password') })}
        ${field({ name: 'confirm_password', label: t('fields.confirm_password'), type: 'password', required: true, autocomplete: 'new-password' })}
      </div><div class="form-actions"><button class="btn btn-primary" type="submit">${t('admin.change_password')}</button></div></form></section>`;
  onSubmit(el.querySelector('form'), async (data, form) => {
    await api('admin/me/password', { method: 'POST', body: data });
    form.reset();
    toast(t('admin.password_changed'), 'success');
  });
}

// ───────────── Audit log ─────────────
async function audit(el) {
  const qp = new URLSearchParams(location.search);
  const { items, page, per } = await api(`admin/audit?${qp}`);
  el.innerHTML = html`${head(t('admin.m.audit'))}
    <form class="filters card" data-filter><div class="search-box">${ic('search', { size: 18 })}<input type="search" name="action" value="${qp.get('action') || ''}" placeholder="${t('admin.audit_filter')}" aria-label="${t('admin.audit_filter')}"></div><button class="btn btn-ghost" type="submit">${t('common.apply')}</button></form>
    <div class="table-wrap card"><table class="table"><thead><tr><th>${t('admin.time')}</th><th>${t('admin.actor')}</th><th>${t('admin.action')}</th><th>${t('admin.target')}</th><th>${t('admin.detail')}</th></tr></thead>
    <tbody>${items.map((a) => html`<tr><td>${formatDateTime(a.created_at)}</td><td>${a.actor_username ? html`@${a.actor_username}` : '—'}</td><td><code>${a.action}</code></td><td>${a.target}</td><td class="small">${a.detail}</td></tr>`)}</tbody></table></div>
    <nav class="pager">${page > 1 ? html`<a class="btn btn-ghost" data-link href="${A}/audit?${new URLSearchParams({ ...Object.fromEntries(qp), page: page - 1 })}">${t('common.prev')}</a>` : ''}${items.length === per ? html`<a class="btn btn-ghost" data-link href="${A}/audit?${new URLSearchParams({ ...Object.fromEntries(qp), page: page + 1 })}">${t('common.next')}</a>` : ''}</nav>`;
  el.querySelector('[data-filter]').addEventListener('submit', (e) => {
    e.preventDefault(); const v = e.target.action.value.trim(); navigate(`${A}/audit${v ? `?action=${encodeURIComponent(v)}` : ''}`);
  });
}

// ───────────── Site settings ─────────────
async function settings(el) {
  const { settings: s, editable } = await api('admin/settings');
  const dis = editable ? '' : 'disabled';
  const sec = (icon, title, body) => html`<section class="form-section card"><h2 class="form-section-title">${ic(icon, { size: 18 })} ${title}</h2><div class="form-grid">${body}</div></section>`;
  el.innerHTML = html`${head(t('admin.m.settings'), '', t('admin.settings_sub'))}
    ${editable ? '' : html`<div class="notice card small">${ic('lock', { size: 18 })}<p>${t('admin.settings_owner_only')}</p></div>`}
    <form class="form admin-form" novalidate>
      ${sec('mail', t('admin.section.contact'), html`
        ${field({ name: 'fanpage_url', label: t('admin.f.fanpage_url'), type: 'url', value: s.fanpage_url, placeholder: 'https://www.facebook.com/…', hint: t('admin.hint_fanpage'), attrs: dis })}
        ${field({ name: 'contact_email', label: t('admin.f.contact_email'), type: 'email', value: s.contact_email, placeholder: 'support@…', attrs: dis })}`)}
      ${sec('info', t('admin.section.company'), html`
        ${field({ name: 'company_name', label: t('admin.f.company_name'), value: s.company_name, attrs: dis })}
        ${field({ name: 'company_location', label: t('admin.f.company_location'), value: s.company_location, attrs: dis })}
        <div class="span-2">${field({ name: 'company_address', label: t('admin.f.company_address'), value: s.company_address, hint: t('admin.hint_address'), attrs: dis })}</div>`)}
      ${sec('alert', t('admin.section.notice'), html`
        <div class="span-2"><p class="hint">${t('admin.hint_notice')}</p></div>
        <div class="span-2">${field({ name: 'maintenance_notice_vi', label: t('admin.f.maintenance_notice_vi'), type: 'textarea', rows: 2, value: s.maintenance_notice_vi, attrs: dis })}</div>
        <div class="span-2">${field({ name: 'maintenance_notice_en', label: t('admin.f.maintenance_notice_en'), type: 'textarea', rows: 2, value: s.maintenance_notice_en, attrs: dis })}</div>`)}
      ${sec('sparkles', t('admin.social_title'), html`<div class="span-2"><p class="hint">${t('admin.hint_social')}</p></div>
        ${['social_youtube', 'social_x', 'social_discord', 'social_tiktok', 'social_instagram'].map((k) => field({ name: k, label: t(`admin.f.${k}`), type: 'url', value: s[k], placeholder: 'https://…', attrs: dis }))}`)}
      ${editable ? html`<div class="form-actions sticky-actions card"><button class="btn btn-primary" type="submit">${t('common.save')}</button></div>` : ''}</form>`;
  if (editable) onSubmit(el.querySelector('form'), async (data) => {
    await api('admin/settings', { method: 'PUT', body: data });
    Object.assign(state.settings, data); state.homeCache = null;
    toast(t('common.saved'), 'success');
  });
}
