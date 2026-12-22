import { t } from './i18n.js';
import { icon } from './icons.js';

// ───────────── Safe HTML templating ─────────────
// Every interpolated value is escaped unless explicitly wrapped with raw(). Arrays are joined.
class Raw { constructor(s) { this.s = String(s); } toString() { return this.s; } }
export const raw = (s) => new Raw(s);
export const esc = (v) => String(v ?? '').replace(/[&<>"'`]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[c]));
const part = (v) => (v instanceof Raw ? v.s : Array.isArray(v) ? v.map(part).join('') : v === false || v === null || v === undefined ? '' : esc(v));
export function html(strings, ...values) {
  let out = strings[0];
  values.forEach((v, i) => { out += part(v) + strings[i + 1]; });
  return raw(out);
}
export const ic = (name, opts) => raw(icon(name, opts));

/** Plain text → paragraphs with line breaks; everything escaped. */
export function textBlock(text) {
  const paras = String(text || '').trim().split(/\n{2,}/).filter(Boolean);
  return raw(paras.map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join(''));
}

/** Only allow https:// or same-site paths in href/src built from data. */
export function safeUrl(u) {
  const s = String(u || '');
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  try { const x = new URL(s); return x.protocol === 'https:' ? x.toString() : ''; } catch { return ''; }
}

// ───────────── API client ─────────────
let reauthHandler = null;
export const setReauthHandler = (fn) => { reauthHandler = fn; };

export class ApiError extends Error {
  constructor(status, data) { super(data?.error || 'error'); this.status = status; this.data = data || {}; }
}

export async function api(path, { method = 'GET', body, retry = true } = {}) {
  const opts = { method, credentials: 'same-origin', headers: {} };
  if (method !== 'GET') {
    opts.headers['content-type'] = 'application/json';
    opts.body = JSON.stringify(body ?? {});
  }
  let res;
  try { res = await fetch(`/api/${path}`, opts); } catch { throw new ApiError(0, { error: 'network_error' }); }
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON */ }
  if (!res.ok) {
    if (res.status === 403 && data?.error === 'reauth_required' && retry && reauthHandler) {
      if (await reauthHandler()) return api(path, { method, body, retry: false });
    }
    throw new ApiError(res.status, data || { error: 'server_error' });
  }
  return data;
}

export function errorText(err) {
  const code = err?.data?.error || err?.message || 'server_error';
  const msg = t(`errors.${code}`);
  return msg === `errors.${code}` ? t('errors.generic') : msg.replace('{min}', err?.data?.min ?? '').replace('{max}', err?.data?.max ?? '');
}

// ───────────── Toasts ─────────────
export function toast(message, kind = 'info') {
  const host = document.getElementById('toasts');
  if (!host) return;
  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  el.innerHTML = `${icon(kind === 'error' ? 'alert' : kind === 'success' ? 'check' : 'info', { size: 18 })}<span></span>`;
  el.querySelector('span').textContent = message;
  host.append(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 3600);
}

// ───────────── Modal dialog ─────────────
export function modal({ title, body, actions = [], onOpen }) {
  return new Promise((resolve) => {
    const prev = document.activeElement;
    const wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    wrap.innerHTML = html`<div class="modal glass" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div class="modal-head"><h2 id="modal-title">${title}</h2>
      <button type="button" class="icon-btn sm" data-close aria-label="${t('common.close')}">${ic('x', { size: 18 })}</button></div>
      <div class="modal-body">${body}</div>
      <div class="modal-actions">${actions.map((a, i) => html`<button type="button" class="btn ${a.kind || 'btn-ghost'}" data-action="${i}">${a.label}</button>`)}</div>
    </div>`.s;
    const close = (v) => { wrap.remove(); document.removeEventListener('keydown', onKey); prev?.focus?.(); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') close(null); };
    wrap.addEventListener('click', async (e) => {
      if (e.target === wrap || e.target.closest('[data-close]')) return close(null);
      const b = e.target.closest('[data-action]');
      if (!b) return;
      const a = actions[Number(b.dataset.action)];
      if (a.handler) {
        setBusy(b, true);
        try { const v = await a.handler(wrap); if (v !== false) close(v ?? a.value ?? true); } finally { if (b.isConnected) setBusy(b, false); }
      } else close(a.value ?? true);
    });
    document.addEventListener('keydown', onKey);
    document.body.append(wrap);
    onOpen?.(wrap);
    (wrap.querySelector('input,textarea,select') || wrap.querySelector('[data-action]'))?.focus();
  });
}

export const confirmDialog = (title, message, { danger = false, confirm = t('common.confirm') } = {}) => modal({
  title, body: html`<p>${message}</p>`,
  actions: [{ label: t('common.cancel'), value: false }, { label: confirm, kind: danger ? 'btn-danger' : 'btn-primary', value: true }],
});

// ───────────── Buttons & forms ─────────────
export function setBusy(btn, busy) {
  if (!btn) return;
  btn.disabled = busy;
  btn.classList.toggle('is-loading', busy);
  btn.setAttribute('aria-busy', busy ? 'true' : 'false');
}

export function flash(btn, ok = true) {
  if (!btn) return;
  btn.classList.add(ok ? 'is-success' : 'is-error');
  setTimeout(() => btn.classList.remove('is-success', 'is-error'), 1400);
}

export function formData(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name || el.disabled) continue;
    if (el.type === 'checkbox') out[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
    else out[el.name] = el.value;
  }
  return out;
}

export function showFieldError(form, err) {
  form.querySelectorAll('.field-error').forEach((e) => e.remove());
  form.querySelectorAll('[aria-invalid]').forEach((e) => e.removeAttribute('aria-invalid'));
  const field = err?.data?.field;
  const msg = errorText(err);
  const input = field && form.querySelector(`[name="${CSS.escape(field)}"]`);
  if (input) {
    // Reveal a field that sits in a hidden tab (e.g. the English tab of an admin form) before focusing it.
    input.closest('[data-tab-panel]')?.dispatchEvent(new CustomEvent('reveal', { bubbles: true }));
    input.setAttribute('aria-invalid', 'true');
    const p = document.createElement('p');
    p.className = 'field-error';
    p.textContent = msg;
    (input.closest('.field') || input.parentElement).append(p);
    input.focus();
  } else {
    let box = form.querySelector('.form-error');
    if (!box) { box = document.createElement('div'); box.className = 'form-error'; box.setAttribute('role', 'alert'); form.prepend(box); }
    box.textContent = msg;
  }
}

/** Wire a form: prevents default, handles busy state, field errors and success. */
export function onSubmit(form, handler) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('[type="submit"]');
    form.querySelector('.form-error')?.remove();
    setBusy(btn, true);
    try {
      await handler(formData(form), form);
      flash(btn, true);
    } catch (err) {
      if (err instanceof ApiError || err?.data) showFieldError(form, err);
      else showFieldError(form, { data: { error: 'generic' } });
      flash(btn, false);
    } finally {
      if (btn?.isConnected) setBusy(btn, false);
    }
  });
}

export async function copyText(text, btn) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.append(ta); ta.select();
    try { document.execCommand('copy'); } catch { /* ignore */ }
    ta.remove();
  }
  if (btn) {
    const label = btn.querySelector('.label');
    const old = label?.textContent;
    btn.classList.add('is-success');
    if (label) label.textContent = t('common.copied');
    setTimeout(() => { btn.classList.remove('is-success'); if (label) label.textContent = old; }, 1600);
  }
  toast(t('common.copied_toast'), 'success');
}

// ───────────── Shared field markup ─────────────
export function field({ name, label, type = 'text', value = '', required = false, autocomplete, hint, max, min, placeholder, rows, options, attrs = '' }) {
  const id = `f-${name}-${Math.random().toString(36).slice(2, 7)}`;
  let control;
  if (type === 'textarea') control = html`<textarea id="${id}" name="${name}" rows="${rows || 5}" ${raw(required ? 'required' : '')} ${raw(max ? `maxlength="${Number(max)}"` : '')} placeholder="${placeholder || ''}" ${raw(attrs)}>${value}</textarea>`;
  else if (type === 'select') control = html`<select id="${id}" name="${name}" ${raw(required ? 'required' : '')} ${raw(attrs)}>${options.map((o) => html`<option value="${o.value}" ${raw(String(o.value) === String(value ?? '') ? 'selected' : '')}>${o.label}</option>`)}</select>`;
  else if (type === 'checkbox') return html`<label class="check"><input type="checkbox" name="${name}" ${raw(value ? 'checked' : '')} ${raw(required ? 'required' : '')} ${raw(attrs)}><span>${label}</span></label>`;
  else {
    control = html`<input id="${id}" name="${name}" type="${type}" value="${value ?? ''}" ${raw(required ? 'required' : '')} ${raw(autocomplete ? `autocomplete="${esc(autocomplete)}"` : '')} ${raw(max ? `maxlength="${Number(max)}"` : '')} ${raw(min ? `minlength="${Number(min)}"` : '')} placeholder="${placeholder || ''}" ${raw(attrs)}>`;
    if (type === 'password') control = html`<div class="pw-wrap">${control}<button type="button" class="pw-toggle" data-pw-toggle aria-label="${t('common.show_password')}">${ic('eye', { size: 18 })}</button></div>`;
  }
  return html`<div class="field"><label for="${id}">${label}${required ? raw(' <span class="req" aria-hidden="true">*</span>') : ''}</label>${control}${hint ? html`<p class="hint">${hint}</p>` : ''}</div>`;
}

export function sectionHead(title, { link, linkLabel, level = 2 } = {}) {
  const h = level === 1 ? html`<h1 class="section-title">${title}</h1>` : html`<h2 class="section-title">${title}</h2>`;
  return html`<div class="section-head"><div>${h}<span class="title-bar" aria-hidden="true"></span></div>
    ${link ? html`<a class="btn btn-pill" href="${link}" data-link>${linkLabel || t('common.view_all')} ${ic('arrowRight', { size: 18 })}</a>` : ''}</div>`;
}

export const emptyState = (title, text, iconName = 'sparkles') => html`<div class="empty card">
  <div class="empty-ico">${ic(iconName, { size: 28 })}</div><h3>${title}</h3>${text ? html`<p class="muted">${text}</p>` : ''}</div>`;

export const skeleton = (n = 3) => html`<div class="skeleton-list" aria-hidden="true">${Array.from({ length: n }, () => raw('<div class="skeleton"></div>'))}</div>`;

export function pager(page, per, total, base) {
  const pages = Math.ceil(total / per);
  if (pages <= 1) return '';
  const href = (p) => { const u = new URL(base, location.origin); u.searchParams.set('page', p); return u.pathname + u.search; };
  return html`<nav class="pager" aria-label="${t('common.pagination')}">
    ${page > 1 ? html`<a class="btn btn-ghost" href="${href(page - 1)}" data-link>${ic('arrowLeft', { size: 18 })} ${t('common.prev')}</a>` : ''}
    <span class="muted">${t('common.page_of', { page, pages })}</span>
    ${page < pages ? html`<a class="btn btn-ghost" href="${href(page + 1)}" data-link>${t('common.next')} ${ic('arrowRight', { size: 18 })}</a>` : ''}
  </nav>`;
}

// Flag emoji (🇺🇸) are not drawn as flags on Windows (they show the letters "US"), so the U.S. flag
// is rendered as a small inline SVG everywhere instead. The text itself keeps the emoji.
const STARS = Array.from({ length: 20 }, (_, i) => `<circle cx="${8 + (i % 5) * 19}" cy="${8 + Math.floor(i / 5) * 18}" r="3.2"/>`).join('');
export const usFlag = () => raw(`<svg class="flag-us" viewBox="0 0 247 130" role="img" aria-label="United States" focusable="false"><rect width="247" height="130" fill="#fff"/>${
  [0, 20, 40, 60, 80, 100, 120].map((y) => `<rect y="${y}" width="247" height="10" fill="#B22234"/>`).join('')
}<rect width="99" height="70" fill="#3C3B6E"/><g fill="#fff">${STARS}</g></svg>`);

/** Escape text and swap every 🇺🇸 for the SVG flag. */
export function withFlag(text) {
  const parts = String(text ?? '').split('🇺🇸');
  return html`${parts.map((p, i) => (i ? html`${usFlag()}${p}` : html`${p}`))}`;
}
