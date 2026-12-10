import { t, formatDate, formatDateTime, formatNumber } from '../i18n.js';
import { html, raw, ic, api, field, onSubmit, toast, emptyState, confirmDialog, errorText, modal, copyText, pager } from '../ui.js';
import { state, setTitle, navigate, refreshUser } from '../app.js';
import { messageList } from './account.js';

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
  ['users', 'users', 'admin'],
  ['tickets', 'ticket', 'support'],
  ['recovery', 'key', 'support'],
  ['staff', 'shield', 'admin'],
  ['audit', 'history', 'admin'],
  ['settings', 'settings', 'admin'],
];

// Client-side mirror of the server's whitelisted CMS fields (server re-validates everything).
const F = {
  games: [['title', 'text', 1], ['slug', 'text'], ['status', ['draft', 'published', 'hidden', 'archived']], ['release_status', ['in_development', 'coming_soon', 'beta', 'released', 'discontinued']],
    ['featured', 'bool'], ['is_new', 'bool'], ['sort_order', 'number'], ['genres', 'text'], ['platforms', 'text'], ['logo_url', 'url'], ['cover_url', 'url'], ['banner_url', 'url'],
    ['description_en', 'textarea'], ['description_vi', 'textarea'], ['screenshots', 'lines'], ['trailer_url', 'url'], ['version', 'text'], ['play_url', 'url'],
    ['download_links.ios', 'url'], ['download_links.android', 'url'], ['download_links.pc', 'url'], ['download_links.web', 'url']],
  news: [['title_en', 'text', 1], ['title_vi', 'text'], ['slug', 'text'], ['category', ['announcement', 'update', 'patch_notes', 'maintenance', 'developer']], ['game_id', 'game'],
    ['status', ['draft', 'scheduled', 'published', 'archived']], ['publish_at', 'datetime'], ['image_url', 'url'], ['summary_en', 'textarea'], ['summary_vi', 'textarea'], ['body_en', 'textarea'], ['body_vi', 'textarea']],
  events: [['title_en', 'text', 1], ['title_vi', 'text'], ['slug', 'text'], ['game_id', 'game'], ['status', ['draft', 'scheduled', 'published', 'archived']], ['publish_at', 'datetime'],
    ['starts_at', 'datetime'], ['ends_at', 'datetime'], ['banner_url', 'url'], ['description_en', 'textarea'], ['description_vi', 'textarea'], ['how_to_en', 'textarea'], ['how_to_vi', 'textarea'],
    ['rules_en', 'textarea'], ['rules_vi', 'textarea'], ['rewards_en', 'textarea'], ['rewards_vi', 'textarea']],
  giftcodes: [['game_id', 'game', 1], ['code', 'text', 1], ['title_en', 'text', 1], ['title_vi', 'text'], ['status', ['draft', 'scheduled', 'published', 'hidden', 'archived']],
    ['publish_at', 'datetime'], ['expires_at', 'datetime'], ['description_en', 'textarea'], ['description_vi', 'textarea'], ['instructions_en', 'textarea'], ['instructions_vi', 'textarea']],
  help_articles: [['title_en', 'text', 1], ['title_vi', 'text'], ['slug', 'text'], ['category_id', 'category'], ['game_id', 'game'], ['is_faq', 'bool'], ['status', ['draft', 'published', 'archived']],
    ['sort_order', 'number'], ['body_en', 'textarea'], ['body_vi', 'textarea']],
  help_categories: [['name_en', 'text', 1], ['name_vi', 'text'], ['slug', 'text'], ['sort_order', 'number']],
};
const LIST_COLS = {
  games: ['title', 'status', 'release_status', 'featured'],
  news: ['title_en', 'category', 'status', 'publish_at'],
  events: ['title_en', 'status', 'starts_at', 'ends_at'],
  giftcodes: ['code', 'title_en', 'status', 'publish_at', 'expires_at'],
  help_articles: ['title_en', 'status', 'is_faq'],
  help_categories: ['name_en', 'name_vi', 'sort_order'],
};

const label = (k) => t(`admin.f.${k.replace('.', '_')}`);
const toLocalInput = (iso) => { if (!iso) return ''; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const statusBadge = (s) => html`<span class="badge status-${s}">${t(`admin.status.${s}`)}</span>`;

export async function admin({ main }) {
  await refreshUser();
  if (!state.user) return navigate(`/login?next=${encodeURIComponent(location.pathname)}`, { replace: true });
  A = state.site?.mode === 'admin' ? '' : '/admin';
  const parts = location.pathname.split('/').filter(Boolean).slice(A ? 1 : 0);
  const mod = parts[0] || 'dashboard';
  if (!state.user.role) return noAccess(main);
  const allowed = MODULES.filter(([, , min]) => can(min));
  const current = allowed.find(([m]) => m === mod);
  setTitle(`${t('nav.admin')} · ${t(`admin.m.${mod}`)}`);
  main.innerHTML = html`<div class="admin-wrap">
    <aside class="admin-side card"><div class="admin-who"><span class="badge">${t(`roles.${state.user.role}`)}</span><strong>${state.user.display_name}</strong><span class="muted small">UID ${state.user.uid}</span></div>
      <nav aria-label="${t('nav.admin')}">${allowed.map(([m, i]) => html`<a href="${A}/${m}" data-link class="${m === mod ? 'on' : ''}" ${raw(m === mod ? 'aria-current="page"' : '')}>${ic(i, { size: 18 })}<span>${t(`admin.m.${m}`)}</span></a>`)}</nav></aside>
    <section class="admin-main" data-admin-main>${current ? '' : emptyState(t('errors.forbidden'), '', 'lock')}</section></div>`;
  if (!current) return;
  const el = main.querySelector('[data-admin-main]');
  const handlers = { dashboard, users, tickets, recovery, staff, audit, settings };
  if (handlers[mod]) return handlers[mod](el, parts.slice(1));
  return parts[1] ? contentForm(el, mod, parts[1]) : contentList(el, mod);
}

function noAccess(main) {
  setTitle(t('nav.admin'));
  main.innerHTML = html`<div class="container page narrow"><div class="empty card"><div class="empty-ico">${ic('lock', { size: 28 })}</div>
    <h1>${t('admin.no_access')}</h1><p class="muted">${t('admin.no_access_text')}</p>
    <details class="bootstrap"><summary>${t('admin.bootstrap_title')}</summary><p class="muted small">${t('admin.bootstrap_text')}</p>
      <form class="form" novalidate>${field({ name: 'token', label: t('admin.bootstrap_token'), type: 'password', required: true, autocomplete: 'off' })}<button class="btn btn-primary" type="submit">${t('admin.bootstrap_go')}</button></form></details>
    <button type="button" class="btn btn-ghost" data-logout>${ic('logout', { size: 18 })} ${t('nav.logout')}</button></div></div>`;
  onSubmit(main.querySelector('form'), async (data) => {
    await api('admin/bootstrap', { method: 'POST', body: data });
    toast(t('admin.bootstrap_done'), 'success');
    navigate(A || '/', { replace: true });
  });
}

const head = (title, actions = '') => html`<div class="admin-head"><h1>${title}</h1><div class="admin-actions">${actions}</div></div>`;

// ───────────── Dashboard (real counts only) ─────────────
async function dashboard(el) {
  const { stats } = await api('admin/dashboard');
  const tile = (k, i, href) => html`<a class="stat card" href="${href}" data-link><span class="tile-ico sky">${ic(i)}</span><span class="stat-n">${formatNumber(stats[k])}</span><span class="muted small">${t(`admin.stats.${k}`)}</span></a>`;
  el.innerHTML = html`${head(t('admin.m.dashboard'))}<div class="stat-grid">
    ${tile('users', 'users', `${A}/users`)}${tile('users_7d', 'sparkles', `${A}/users`)}${tile('games', 'gamepad', `${A}/games`)}${tile('news', 'news', `${A}/news`)}
    ${tile('giftcodes', 'gift', `${A}/giftcodes`)}${tile('open_tickets', 'ticket', `${A}/tickets`)}${tile('pending_recovery', 'key', `${A}/recovery`)}${tile('deletion_requests', 'trash', `${A}/users?status=deletion_requested`)}
  </div><p class="muted small">${t('admin.stats_note')}</p>`;
}

// ───────────── Generic CMS ─────────────
async function contentList(el, entity) {
  const qp = new URLSearchParams(location.search);
  const [data, opts] = await Promise.all([api(`admin/content/${entity}?${qp}`), api('admin/options')]);
  const gameName = Object.fromEntries(opts.games.map((g) => [g.id, g.title]));
  const statuses = F[entity].find(([k]) => k === 'status')?.[1];
  const cell = (row, c) => {
    const v = row[c];
    if (c === 'status') return statusBadge(v);
    if (/_at$/.test(c)) return v ? formatDateTime(v) : '—';
    if (c === 'featured' || c === 'is_faq') return v ? ic('check', { size: 16 }) : '';
    if (c === 'code') return html`<code translate="no">${v}</code>`;
    if (c === 'release_status') return t(`release.${v}`);
    if (c === 'category') return t(`news_cat.${v}`);
    return v ?? '';
  };
  el.innerHTML = html`${head(t(`admin.m.${entity}`), html`<a class="btn btn-primary" href="${A}/${entity}/new" data-link>${ic('plus', { size: 18 })} ${t('admin.new')}</a>`)}
    ${entity === 'giftcodes' ? html`<div class="notice card small">${ic('info', { size: 18 })}<p>${t('admin.giftcode_rule')}</p></div>` : ''}
    <form class="filters card" data-filter><div class="search-box">${ic('search', { size: 18 })}<input type="search" name="q" value="${qp.get('q') || ''}" placeholder="${t('common.search')}" aria-label="${t('common.search')}"></div>
      ${Array.isArray(statuses) ? html`<select name="status" aria-label="${t('admin.f.status')}"><option value="">${t('common.all')}</option>${statuses.map((s) => html`<option value="${s}" ${raw(qp.get('status') === s ? 'selected' : '')}>${t(`admin.status.${s}`)}</option>`)}</select>` : ''}
      <button class="btn btn-ghost" type="submit">${t('common.apply')}</button></form>
    ${data.items.length ? html`<div class="table-wrap card"><table class="table"><thead><tr>${LIST_COLS[entity].map((c) => html`<th>${label(c)}</th>`)}${entity !== 'games' && entity !== 'help_categories' ? html`<th>${label('game_id')}</th>` : ''}<th></th></tr></thead>
      <tbody>${data.items.map((r) => html`<tr>${LIST_COLS[entity].map((c) => html`<td>${cell(r, c)}</td>`)}${entity !== 'games' && entity !== 'help_categories' ? html`<td>${gameName[r.game_id] || '—'}</td>` : ''}
        <td class="row-actions"><a class="btn btn-ghost btn-sm" href="${A}/${entity}/${r.id}" data-link>${ic('edit', { size: 16 })} ${t('common.edit')}</a></td></tr>`)}</tbody></table></div>`
      : emptyState(t('admin.empty'), '', 'list')}
    ${pager(data.page, data.per, data.total, location.pathname + location.search)}`;
  el.querySelector('[data-filter]').addEventListener('submit', (e) => {
    e.preventDefault();
    const p = new URLSearchParams();
    for (const [k, v] of new FormData(e.target)) if (v) p.set(k, v);
    navigate(`${A}/${entity}${p.toString() ? '?' + p : ''}`);
  });
}

async function contentForm(el, entity, id) {
  const isNew = id === 'new';
  const [opts, item] = await Promise.all([api('admin/options'), isNew ? null : api(`admin/content/${entity}/${id}`).then((r) => r.item)]);
  const val = (k) => {
    if (!item) return '';
    if (k.startsWith('download_links.')) return item.download_links?.[k.split('.')[1]] || '';
    if (k === 'screenshots') return (item.screenshots || []).join('\n');
    return item[k] ?? '';
  };
  const control = ([k, type, req]) => {
    const common = { name: k, label: label(k), required: !!req, value: val(k) };
    if (Array.isArray(type)) return field({ ...common, type: 'select', options: type.map((v) => ({ value: v, label: k === 'status' ? t(`admin.status.${v}`) : k === 'category' ? t(`news_cat.${v}`) : t(`release.${v}`) })) });
    if (type === 'game') return field({ ...common, type: 'select', options: [{ value: '', label: '—' }, ...opts.games.map((g) => ({ value: g.id, label: g.title }))] });
    if (type === 'category') return field({ ...common, type: 'select', options: [{ value: '', label: '—' }, ...opts.help_categories.map((c) => ({ value: c.id, label: c.name_en }))] });
    if (type === 'bool') return field({ ...common, type: 'checkbox', value: !!val(k) });
    if (type === 'textarea' || type === 'lines') return html`<div class="span-2">${field({ ...common, type: 'textarea', rows: type === 'lines' ? 3 : 6, hint: type === 'lines' ? t('admin.hint_lines') : (k.endsWith('_vi') ? t('admin.hint_vi') : '') })}</div>`;
    if (type === 'datetime') return field({ ...common, type: 'datetime-local', value: toLocalInput(val(k)), hint: t('admin.hint_local_time') });
    if (type === 'number') return field({ ...common, type: 'number' });
    if (type === 'url') return field({ ...common, type: 'url', placeholder: 'https://', hint: t('admin.hint_url') });
    return field({ ...common, hint: k === 'slug' ? t('admin.hint_slug') : k === 'code' ? t('admin.hint_code') : k === 'genres' || k === 'platforms' ? t(`admin.hint_${k}`) : '' });
  };
  el.innerHTML = html`<a class="back" href="${A}/${entity}" data-link>${ic('arrowLeft', { size: 18 })} ${t(`admin.m.${entity}`)}</a>
    ${head(isNew ? t('admin.create_title', { what: t(`admin.m.${entity}`) }) : t('admin.edit_title', { what: t(`admin.m.${entity}`) }),
      isNew ? '' : html`<button class="btn btn-danger btn-sm" type="button" data-delete>${ic('trash', { size: 16 })} ${t('common.delete')}</button>`)}
    <form class="card form" novalidate><div class="form-grid">${F[entity].map(control)}</div>
      <div class="form-actions"><a class="btn btn-ghost" href="${A}/${entity}" data-link>${t('common.cancel')}</a><button class="btn btn-primary" type="submit">${t('common.save')}</button></div></form>`;
  onSubmit(el.querySelector('form'), async (data) => {
    const body = {};
    for (const [k, type] of F[entity]) {
      let v = data[k];
      if (type === 'datetime') v = v ? new Date(v).toISOString() : '';
      if (k.startsWith('download_links.')) { (body.download_links ||= {})[k.split('.')[1]] = v; continue; }
      body[k] = v;
    }
    if (isNew) await api(`admin/content/${entity}`, { method: 'POST', body });
    else await api(`admin/content/${entity}/${id}`, { method: 'PUT', body });
    state.homeCache = null;
    toast(t('common.saved'), 'success');
    navigate(`${A}/${entity}`);
  });
  el.querySelector('[data-delete]')?.addEventListener('click', async () => {
    if (!(await confirmDialog(t('common.delete'), t('admin.delete_confirm'), { danger: true, confirm: t('common.delete') }))) return;
    try { await api(`admin/content/${entity}/${id}`, { method: 'DELETE' }); state.homeCache = null; toast(t('admin.deleted'), 'success'); navigate(`${A}/${entity}`); }
    catch (e) { toast(errorText(e), 'error'); }
  });
}

// ───────────── Users ─────────────
async function users(el) {
  const qp = new URLSearchParams(location.search);
  const data = await api(`admin/users?${qp}`);
  el.innerHTML = html`${head(t('admin.m.users'))}
    <form class="filters card" data-filter><div class="search-box">${ic('search', { size: 18 })}<input type="search" name="q" value="${qp.get('q') || ''}" placeholder="${t('admin.user_search')}" aria-label="${t('admin.user_search')}"></div>
      <select name="status" aria-label="${t('account.status')}"><option value="">${t('common.all')}</option>${['active', 'suspended', 'deletion_requested'].map((s) => html`<option value="${s}" ${raw(qp.get('status') === s ? 'selected' : '')}>${t(`account.status_${s}`)}</option>`)}</select>
      <button class="btn btn-ghost" type="submit">${t('common.apply')}</button></form>
    ${data.items.length ? html`<div class="table-wrap card"><table class="table"><thead><tr><th>UID</th><th>${t('fields.username')}</th><th>${t('fields.display_name')}</th><th>${t('account.status')}</th><th>${t('account.created')}</th><th>${t('account.secondary')}</th><th></th></tr></thead>
      <tbody>${data.items.map((u) => html`<tr><td><code>${u.uid}</code></td><td>${u.username}${u.role ? html` <span class="badge">${t(`roles.${u.role}`)}</span>` : ''}</td><td>${u.display_name}</td>
        <td>${t(`account.status_${u.status}`)}</td><td>${formatDate(u.created_at)}</td><td>${u.has_secondary ? ic('check', { size: 16 }) : '—'}</td>
        <td class="row-actions">${u.role === 'owner' || u.uid === state.user.uid ? '' : html`
          ${u.status === 'suspended' ? html`<button class="btn btn-ghost btn-sm" data-act="active" data-uid="${u.uid}">${t('admin.reactivate')}</button>` : html`<button class="btn btn-ghost btn-sm" data-act="suspended" data-uid="${u.uid}">${t('admin.suspend')}</button>`}
          ${u.role ? '' : html`<button class="btn btn-danger btn-sm" data-act="delete" data-uid="${u.uid}">${t('common.delete')}</button>`}`}</td></tr>`)}</tbody></table></div>` : emptyState(t('admin.empty'), '', 'users')}
    ${pager(data.page, data.per, data.total, location.pathname + location.search)}`;
  el.querySelector('[data-filter]').addEventListener('submit', (e) => {
    e.preventDefault(); const p = new URLSearchParams(); for (const [k, v] of new FormData(e.target)) if (v) p.set(k, v);
    navigate(`${A}/users${p.toString() ? '?' + p : ''}`);
  });
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const { act, uid } = b.dataset;
    try {
      if (act === 'delete') {
        if (!(await confirmDialog(t('common.delete'), t('admin.delete_user_confirm', { uid }), { danger: true, confirm: t('common.delete') }))) return;
        await api(`admin/users/${uid}`, { method: 'DELETE' });
      } else {
        if (!(await confirmDialog(t(act === 'suspended' ? 'admin.suspend' : 'admin.reactivate'), uid))) return;
        await api(`admin/users/${uid}/status`, { method: 'POST', body: { status: act } });
      }
      toast(t('common.saved'), 'success'); navigate(location.pathname + location.search, { replace: true });
    } catch (err) { toast(errorText(err), 'error'); }
  });
}

// ───────────── Tickets (staff) ─────────────
async function tickets(el, rest) {
  if (rest[0]) return ticketView(el, rest[0]);
  const qp = new URLSearchParams(location.search);
  if (!qp.has('status')) qp.set('status', 'active');
  const data = await api(`admin/tickets?${qp}`);
  const statuses = ['active', 'open', 'in_review', 'waiting_for_player', 'resolved', 'closed'];
  el.innerHTML = html`${head(t('admin.m.tickets'))}
    <div class="chips">${statuses.map((s) => html`<a class="chip ${qp.get('status') === s ? 'on' : ''}" href="${A}/tickets?status=${s}" data-link>${s === 'active' ? t('admin.active') : t(`tickets.status_${s}`)}</a>`)}</div>
    ${data.items.length ? html`<div class="table-wrap card"><table class="table"><thead><tr><th>${t('tickets.ref')}</th><th>${t('fields.subject')}</th><th>${t('fields.category')}</th><th>${t('fields.game')}</th><th>UID</th><th>${t('tickets.status')}</th><th>${t('admin.assigned')}</th><th>${t('tickets.updated')}</th></tr></thead>
      <tbody>${data.items.map((x) => html`<tr><td><a href="${A}/tickets/${x.ref}" data-link>${x.ref}</a></td><td>${x.subject}</td><td>${t(`tickets.cat_${x.category}`)}</td><td>${x.game_title || '—'}</td><td><code>${x.user_uid}</code></td>
        <td><span class="badge status-${x.status}">${t(`tickets.status_${x.status}`)}</span></td><td>${x.assigned_username || '—'}</td><td>${formatDateTime(x.updated_at)}</td></tr>`)}</tbody></table></div>`
      : emptyState(t('admin.empty'), '', 'ticket')}
    ${pager(data.page, data.per, data.total, location.pathname + location.search)}`;
}

async function ticketView(el, ref) {
  const { ticket: tk, messages } = await api(`admin/tickets/${ref}`);
  el.innerHTML = html`<a class="back" href="${A}/tickets" data-link>${ic('arrowLeft', { size: 18 })} ${t('admin.m.tickets')}</a>
    <section class="card"><div class="row-between"><div><p class="muted small">${tk.ref} · ${t(`tickets.cat_${tk.category}`)} · ${tk.game_title || '—'}</p><h1 class="h2">${tk.subject}</h1>
      <p class="small">${t('admin.player')}: <strong>${tk.user_display_name}</strong> (@${tk.user_username}, UID <code>${tk.user_uid}</code>)${tk.ingame_uid ? html` · ${t('fields.ingame_uid')}: <code>${tk.ingame_uid}</code>` : ''}</p></div>
      <span class="badge status-${tk.status}">${t(`tickets.status_${tk.status}`)}</span></div>
      ${messageList(messages)}
      <form class="form" novalidate>
        ${field({ name: 'reply', label: t('admin.staff_reply'), type: 'textarea', rows: 4, max: 5000 })}
        <div class="form-grid">
          ${field({ name: 'status', label: t('tickets.status'), type: 'select', value: tk.status, options: ['open', 'in_review', 'waiting_for_player', 'resolved', 'closed'].map((s) => ({ value: s, label: t(`tickets.status_${s}`) })) })}
          ${field({ name: 'assign', label: t('admin.assigned'), type: 'select', value: '', options: [{ value: '', label: t('admin.keep_assignment') }, { value: 'me', label: t('admin.assign_me') }, { value: 'none', label: t('admin.unassign') }] })}
        </div>
        <div class="form-actions"><button class="btn btn-primary" type="submit">${t('common.save')}</button></div>
      </form></section>`;
  onSubmit(el.querySelector('form'), async (data) => {
    if (!data.assign) delete data.assign;
    await api(`admin/tickets/${tk.ref}`, { method: 'POST', body: data });
    toast(t('common.saved'), 'success'); navigate(location.pathname, { replace: true });
  });
}

// ───────────── Password recovery review ─────────────
async function recovery(el) {
  const qp = new URLSearchParams(location.search);
  const status = qp.get('status') || 'open';
  const { items } = await api(`admin/recovery?status=${encodeURIComponent(status)}`);
  const vBadge = (v) => html`<span class="badge ${v === 'matched' ? 'badge-ok' : 'badge-warn'}">${t(`admin.verify.${v}`)}</span>`;
  el.innerHTML = html`${head(t('admin.m.recovery'))}
    <div class="notice card warn small">${ic('shield', { size: 18 })}<p>${t('admin.recovery_rules')}</p></div>
    <div class="chips">${['open', 'completed', 'rejected', 'all'].map((s) => html`<a class="chip ${status === s ? 'on' : ''}" href="${A}/recovery?status=${s}" data-link>${t(`admin.rstatus.${s}`)}</a>`)}</div>
    ${items.length ? html`<div class="rec-list">${items.map((r) => html`<article class="card rec-card">
      <div class="row-between"><div><h3><code>${r.id}</code></h3><p class="muted small">${formatDateTime(r.created_at)} · ${t('admin.expires')} ${formatDateTime(r.expires_at)}</p></div><span class="badge status-${r.status}">${t(`admin.rstatus.${r.status}`)}</span></div>
      <dl class="kv small">
        <div><dt>${t('admin.account')}</dt><dd>${r.username ? html`<strong>${r.username}</strong> · UID <code>${r.uid}</code> · ${t(`account.status_${r.account_status}`)}` : html`<em>${t('admin.no_account')}</em>`}</dd></div>
        ${r.account_created_at ? html`<div><dt>${t('account.created')}</dt><dd>${formatDateTime(r.account_created_at)}</dd></div>` : ''}
        <div><dt>${t('admin.method')}</dt><dd>${t(`admin.methods.${r.method}`)} ${vBadge(r.verification)}</dd></div>
        <div><dt>${t('admin.same_ip')}</dt><dd>${r.same_ip_24h}</dd></div>
        ${r.staff_note ? html`<div><dt>${t('admin.note')}</dt><dd>${r.staff_note}</dd></div>` : ''}
      </dl>
      ${['pending', 'needs_info', 'approved'].includes(r.status) ? html`<div class="row-actions wrap">
        <button class="btn btn-ghost btn-sm" data-r="needs_info" data-id="${r.id}">${t('admin.request_info')}</button>
        ${can('admin') ? html`<button class="btn btn-ghost btn-sm" data-r="rejected" data-id="${r.id}">${t('admin.reject')}</button>
          ${r.username ? html`<button class="btn btn-primary btn-sm" data-r="issue" data-id="${r.id}">${ic('key', { size: 16 })} ${t('admin.issue_code')}</button>` : ''}` : ''}
      </div>` : ''}
    </article>`)}</div>` : emptyState(t('admin.empty'), '', 'key')}`;
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-r]'); if (!b) return;
    const id = b.dataset.id;
    if (b.dataset.r === 'issue') return issueCode(id);
    const note = await modal({
      title: b.dataset.r === 'rejected' ? t('admin.reject') : t('admin.request_info'),
      body: html`<form>${field({ name: 'note', label: t('admin.note'), type: 'textarea', rows: 3, max: 1000 })}</form>`,
      actions: [{ label: t('common.cancel'), value: null }, { label: t('common.confirm'), kind: 'btn-primary', handler: (w) => w.querySelector('textarea').value }],
    });
    if (note === null) return;
    try { await api(`admin/recovery/${id}/status`, { method: 'POST', body: { status: b.dataset.r, note } }); toast(t('common.saved'), 'success'); navigate(location.pathname + location.search, { replace: true }); }
    catch (err) { toast(errorText(err), 'error'); }
  });
}

async function issueCode(id) {
  const result = await modal({
    title: t('admin.issue_code'),
    body: html`<p class="muted small">${t('admin.issue_warning')}</p><form class="form">
      ${field({ name: 'note', label: t('admin.evidence_note'), type: 'textarea', rows: 3, max: 1000, required: true, hint: t('admin.evidence_hint') })}
      ${field({ name: 'ownership_verified', type: 'checkbox', label: t('admin.ownership_check') })}</form>`,
    actions: [{ label: t('common.cancel'), value: null }, {
      label: t('admin.issue_code'), kind: 'btn-primary',
      handler: async (w) => {
        try {
          return await api(`admin/recovery/${id}/issue-code`, { method: 'POST', body: { note: w.querySelector('textarea').value, ownership_verified: w.querySelector('input[type=checkbox]').checked } });
        } catch (err) { toast(errorText(err), 'error'); return false; }
      },
    }],
  });
  if (!result?.code) return;
  await modal({
    title: t('admin.code_ready'),
    body: html`<p>${t('admin.code_once')}</p><div class="code-row"><code class="code-text big" translate="no">${result.code}</code><button type="button" class="btn btn-primary btn-sm" data-copy-code>${ic('copy', { size: 16 })}<span class="label">${t('giftcodes.copy')}</span></button></div>
      <p class="muted small">${t('admin.code_expires', { time: formatDateTime(result.expires_at) })}</p>`,
    actions: [{ label: t('common.done'), kind: 'btn-primary' }],
    onOpen: (w) => w.querySelector('[data-copy-code]').addEventListener('click', (e) => copyText(result.code, e.currentTarget)),
  });
  navigate(location.pathname + location.search, { replace: true });
}

// ───────────── Staff & roles ─────────────
async function staff(el) {
  const { items } = await api('admin/staff');
  const grantable = can('owner') ? ['admin', 'moderator', 'support'] : ['moderator', 'support'];
  el.innerHTML = html`${head(t('admin.m.staff'))}
    <div class="table-wrap card"><table class="table"><thead><tr><th>UID</th><th>${t('fields.username')}</th><th>${t('fields.display_name')}</th><th>${t('account.role')}</th><th>${t('tickets.updated')}</th><th></th></tr></thead>
    <tbody>${items.map((s) => html`<tr><td><code>${s.uid}</code></td><td>${s.username}</td><td>${s.display_name}</td><td><span class="badge">${t(`roles.${s.role}`)}</span></td><td>${formatDate(s.updated_at)}</td>
      <td>${s.role !== 'owner' && s.uid !== state.user.uid && RANK[s.role] < RANK[state.user.role] ? html`<button class="btn btn-ghost btn-sm" data-revoke="${s.uid}">${t('admin.revoke')}</button>` : ''}</td></tr>`)}</tbody></table></div>
    <section class="card"><h2 class="card-title">${t('admin.grant_role')}</h2>
      <form class="form" novalidate><div class="form-grid">
        ${field({ name: 'uid', label: 'UID', required: true, max: 5, placeholder: 'A7K2P', attrs: 'autocapitalize="characters" pattern="[A-Za-z0-9]{5}"' })}
        ${field({ name: 'role', label: t('account.role'), type: 'select', options: grantable.map((r) => ({ value: r, label: t(`roles.${r}`) })) })}
      </div><p class="hint">${t('admin.grant_hint')}</p><button class="btn btn-primary" type="submit">${t('admin.grant')}</button></form></section>`;
  onSubmit(el.querySelector('form'), async (data) => {
    await api(`admin/staff/${encodeURIComponent(data.uid.trim().toUpperCase())}`, { method: 'POST', body: { role: data.role } });
    toast(t('common.saved'), 'success'); navigate(`${A}/staff`, { replace: true });
  });
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-revoke]'); if (!b) return;
    if (!(await confirmDialog(t('admin.revoke'), b.dataset.revoke, { danger: true }))) return;
    try { await api(`admin/staff/${b.dataset.revoke}`, { method: 'POST', body: { role: 'none' } }); navigate(`${A}/staff`, { replace: true }); }
    catch (err) { toast(errorText(err), 'error'); }
  });
}

// ───────────── Audit log ─────────────
async function audit(el) {
  const qp = new URLSearchParams(location.search);
  const { items, page, per } = await api(`admin/audit?${qp}`);
  el.innerHTML = html`${head(t('admin.m.audit'))}
    <form class="filters card" data-filter><div class="search-box">${ic('search', { size: 18 })}<input type="search" name="action" value="${qp.get('action') || ''}" placeholder="${t('admin.audit_filter')}" aria-label="${t('admin.audit_filter')}"></div><button class="btn btn-ghost" type="submit">${t('common.apply')}</button></form>
    <div class="table-wrap card"><table class="table"><thead><tr><th>${t('admin.time')}</th><th>${t('admin.actor')}</th><th>${t('admin.action')}</th><th>${t('admin.target')}</th><th>${t('admin.detail')}</th></tr></thead>
    <tbody>${items.map((a) => html`<tr><td>${formatDateTime(a.created_at)}</td><td>${a.actor_username ? html`${a.actor_username} <code>${a.actor_uid}</code>` : '—'}</td><td><code>${a.action}</code></td><td>${a.target}</td><td class="small">${a.detail}</td></tr>`)}</tbody></table></div>
    <nav class="pager">${page > 1 ? html`<a class="btn btn-ghost" data-link href="${A}/audit?${new URLSearchParams({ ...Object.fromEntries(qp), page: page - 1 })}">${t('common.prev')}</a>` : ''}${items.length === per ? html`<a class="btn btn-ghost" data-link href="${A}/audit?${new URLSearchParams({ ...Object.fromEntries(qp), page: page + 1 })}">${t('common.next')}</a>` : ''}</nav>`;
  el.querySelector('[data-filter]').addEventListener('submit', (e) => {
    e.preventDefault(); const v = e.target.action.value.trim(); navigate(`${A}/audit${v ? `?action=${encodeURIComponent(v)}` : ''}`);
  });
}

// ───────────── Site settings ─────────────
async function settings(el) {
  const { settings: s, editable } = await api('admin/settings');
  const dis = editable ? '' : 'disabled';
  el.innerHTML = html`${head(t('admin.m.settings'))}
    ${editable ? '' : html`<div class="notice card small">${ic('lock', { size: 18 })}<p>${t('admin.settings_owner_only')}</p></div>`}
    <form class="card form" novalidate><div class="form-grid">
      ${field({ name: 'fanpage_url', label: t('admin.f.fanpage_url'), type: 'url', value: s.fanpage_url, placeholder: 'https://www.facebook.com/…', hint: t('admin.hint_fanpage'), attrs: dis })}
      ${field({ name: 'contact_email', label: t('admin.f.contact_email'), type: 'email', value: s.contact_email, attrs: dis })}
      ${field({ name: 'company_name', label: t('admin.f.company_name'), value: s.company_name, attrs: dis })}
      ${field({ name: 'company_location', label: t('admin.f.company_location'), value: s.company_location, attrs: dis })}
      <div class="span-2">${field({ name: 'company_address', label: t('admin.f.company_address'), value: s.company_address, hint: t('admin.hint_address'), attrs: dis })}</div>
      <div class="span-2">${field({ name: 'maintenance_notice_en', label: t('admin.f.maintenance_notice_en'), type: 'textarea', rows: 2, value: s.maintenance_notice_en, attrs: dis })}</div>
      <div class="span-2">${field({ name: 'maintenance_notice_vi', label: t('admin.f.maintenance_notice_vi'), type: 'textarea', rows: 2, value: s.maintenance_notice_vi, attrs: dis })}</div>
    </div>${editable ? html`<div class="form-actions"><button class="btn btn-primary" type="submit">${t('common.save')}</button></div>` : ''}</form>`;
  if (editable) onSubmit(el.querySelector('form'), async (data) => {
    await api('admin/settings', { method: 'PUT', body: data });
    Object.assign(state.settings, data); state.homeCache = null;
    toast(t('common.saved'), 'success');
  });
}
