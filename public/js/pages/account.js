import { t, formatDate, formatDateTime } from '../i18n.js';
import { html, raw, ic, api, field, onSubmit, toast, sectionHead, emptyState, copyText, confirmDialog, errorText } from '../ui.js';
import { state, setTitle, navigate, refreshUser, isAdminHost } from '../app.js';

const safeNext = (n) => (n && n.startsWith('/') && !n.startsWith('//') && !n.startsWith('/\\') ? n : (isAdminHost() ? '/' : '/account'));

function requireLogin() {
  if (state.user) return true;
  navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`, { replace: true });
  return false;
}

const authShell = (title, sub, body, footer = '') => html`<div class="container page auth-page">
  <div class="auth-card card glass">
    <div class="auth-head"><span class="tile-ico sky">${ic('shield')}</span><h1>${title}</h1>${sub ? html`<p class="muted">${sub}</p>` : ''}</div>
    ${body}
    ${footer ? html`<div class="auth-foot">${footer}</div>` : ''}
  </div></div>`;

const statusBadge = (s) => html`<span class="badge ${s === 'active' ? 'badge-ok' : 'badge-warn'}">${t(`account.status_${s}`)}</span>`;
const ticketBadge = (s) => html`<span class="badge status-${s}">${t(`tickets.status_${s}`)}</span>`;

// ───────────── Register / Login ─────────────
export async function register({ main }) {
  setTitle(t('nav.register'));
  if (state.user) return navigate('/account', { replace: true });
  main.innerHTML = authShell(t('auth.register_title'), t('auth.register_sub'), html`
    <div class="notice small">${ic('info', { size: 18 })}<p>${t('auth.website_only')}</p></div>
    <form class="form" novalidate>
      ${field({ name: 'display_name', label: t('fields.display_name'), required: true, max: 32, autocomplete: 'nickname', hint: t('hints.display_name') })}
      ${field({ name: 'username', label: t('fields.username'), required: true, max: 24, autocomplete: 'username', hint: t('hints.username'), attrs: 'autocapitalize="none" spellcheck="false"' })}
      ${field({ name: 'password', label: t('fields.password'), type: 'password', required: true, autocomplete: 'new-password', hint: t('hints.password') })}
      ${field({ name: 'confirm_password', label: t('fields.confirm_password'), type: 'password', required: true, autocomplete: 'new-password' })}
      ${field({ name: 'accept_terms', type: 'checkbox', label: raw(t('auth.accept_terms_html')) })}
      <button class="btn btn-primary btn-block" type="submit">${t('auth.create_account')}</button>
    </form>`, html`${t('auth.have_account')} <a href="/login" data-link>${t('nav.login')}</a>`);
  onSubmit(main.querySelector('form'), async (data) => {
    const res = await api('auth/register', { method: 'POST', body: data });
    state.user = res.user;
    toast(t('auth.welcome', { uid: res.user.uid }), 'success');
    navigate('/account');
  });
}

export async function login({ main, query }) {
  setTitle(t('nav.login'));
  const next = safeNext(query.get('next'));
  if (state.user) return navigate(next, { replace: true });
  const adminHost = isAdminHost();
  main.innerHTML = authShell(adminHost ? t('admin.login_title') : t('auth.login_title'), adminHost ? t('admin.login_sub') : t('auth.login_sub'), html`
    <form class="form" novalidate>
      ${field({ name: 'username', label: t('fields.username'), required: true, autocomplete: 'username', attrs: 'autocapitalize="none" spellcheck="false"' })}
      ${field({ name: 'password', label: t('fields.password'), type: 'password', required: true, autocomplete: 'current-password' })}
      <div class="row-between">${adminHost
        ? html`<a href="${state.site.public_url}/forgot-password" class="small">${t('auth.forgot')}</a>`
        : html`<a href="/forgot-password" data-link class="small">${t('auth.forgot')}</a>`}</div>
      <button class="btn btn-primary btn-block" type="submit">${t('nav.login')}</button>
    </form>`, adminHost
    ? html`<a href="${state.site.public_url}">${t('admin.back_to_site')}</a>`
    : html`${t('auth.no_account')} <a href="/register" data-link>${t('nav.register')}</a>`);
  onSubmit(main.querySelector('form'), async (data) => {
    await api('auth/login', { method: 'POST', body: data });
    await refreshUser();
    toast(t('auth.signed_in'), 'success');
    navigate(next);
  });
}

// ───────────── Forgot password (Fanpage-assisted) ─────────────
export async function forgot({ main }) {
  setTitle(t('recovery.title'));
  main.innerHTML = authShell(t('recovery.title'), t('recovery.sub'), html`
    <ol class="steps small"><li class="on">${t('recovery.step1')}</li><li>${t('recovery.step2')}</li><li>${t('recovery.step3')}</li></ol>
    <form class="form" novalidate data-step1>
      ${field({ name: 'username', label: t('fields.username'), required: true, autocomplete: 'username', attrs: 'autocapitalize="none" spellcheck="false"' })}
      <fieldset class="radio-cards"><legend>${t('recovery.choose_method')}</legend>
        <label class="radio-card"><input type="radio" name="method" value="secondary_password" checked><span>${ic('key', { size: 20 })}<strong>${t('recovery.method_secondary')}</strong><small class="muted">${t('recovery.method_secondary_hint')}</small></span></label>
        <label class="radio-card"><input type="radio" name="method" value="creation_date"><span>${ic('calendar', { size: 20 })}<strong>${t('recovery.method_date')}</strong><small class="muted">${t('recovery.method_date_hint')}</small></span></label>
      </fieldset>
      <div data-m="secondary_password">${field({ name: 'secondary_password', label: t('fields.secondary_password'), type: 'password', autocomplete: 'off' })}</div>
      <div data-m="creation_date" hidden>${field({ name: 'creation_date', label: t('fields.creation_date'), type: 'date', hint: t('hints.creation_date') })}</div>
      <button class="btn btn-primary btn-block" type="submit">${t('recovery.submit')}</button>
    </form>
    <div data-result hidden></div>`,
  html`<a href="/recover" data-link>${t('recovery.have_code')}</a> · <a href="/login" data-link>${t('nav.login')}</a>`);
  const form = main.querySelector('[data-step1]');
  const sync = () => {
    const m = form.querySelector('input[name=method]:checked').value;
    form.querySelectorAll('[data-m]').forEach((d) => {
      d.hidden = d.dataset.m !== m;
      d.querySelectorAll('input').forEach((i) => { i.disabled = d.hidden; });
    });
  };
  form.addEventListener('change', sync); sync();
  onSubmit(form, async (data) => {
    const res = await api('recovery/request', { method: 'POST', body: data });
    try { sessionStorage.setItem('usg.rr', res.request_id); } catch { /* ignore */ }
    form.hidden = true;
    main.querySelector('.steps li:nth-child(2)').classList.add('on');
    const fanpage = state.settings.fanpage_url;
    const out = main.querySelector('[data-result]');
    out.hidden = false;
    out.innerHTML = html`<div class="result-card">
      <p>${t('recovery.request_created')}</p>
      <div class="code-row"><code class="code-text big" translate="no">${res.request_id}</code>
        <button type="button" class="btn btn-primary btn-sm" data-copy="${res.request_id}">${ic('copy', { size: 16 })}<span class="label">${t('giftcodes.copy')}</span></button></div>
      <p class="strong">${t('recovery.contact_fanpage')}</p>
      ${fanpage ? html`<a class="btn btn-cyan btn-block" href="${fanpage}" target="_blank" rel="noopener noreferrer">${ic('facebook', { size: 18 })} ${t('recovery.open_fanpage')}</a>`
        : html`<p class="notice small">${ic('info', { size: 18 })} ${t('recovery.fanpage_pending')}</p>`}
      <ul class="warn-list small">
        <li>${t('recovery.warn_never_share')}</li><li>${t('recovery.warn_review')}</li><li>${t('recovery.warn_expiry')}</li>
      </ul>
      <a class="btn btn-ghost btn-block" href="/recover?request=${res.request_id}" data-link>${t('recovery.have_code')}</a>
    </div>`;
    out.querySelector('[data-copy]').addEventListener('click', (e) => copyText(res.request_id, e.currentTarget));
  });
}

export async function recover({ main, query }) {
  setTitle(t('recovery.enter_code_title'));
  let saved = '';
  try { saved = sessionStorage.getItem('usg.rr') || ''; } catch { /* ignore */ }
  const reqId = (query.get('request') || saved).toUpperCase();
  main.innerHTML = authShell(t('recovery.enter_code_title'), t('recovery.enter_code_sub'), html`
    <ol class="steps small"><li class="on">${t('recovery.step1')}</li><li class="on">${t('recovery.step2')}</li><li class="on">${t('recovery.step3')}</li></ol>
    <form class="form" novalidate>
      ${field({ name: 'request_id', label: t('fields.request_id'), value: reqId, required: true, placeholder: 'RR-XXXXXXXX', attrs: 'autocapitalize="characters" spellcheck="false"' })}
      ${field({ name: 'code', label: t('fields.recovery_code'), required: true, placeholder: 'XXXXX-XXXXX', autocomplete: 'one-time-code', hint: t('hints.recovery_code'), attrs: 'autocapitalize="characters" spellcheck="false"' })}
      ${field({ name: 'new_password', label: t('fields.new_password'), type: 'password', required: true, autocomplete: 'new-password', hint: t('hints.password') })}
      ${field({ name: 'confirm_password', label: t('fields.confirm_new_password'), type: 'password', required: true, autocomplete: 'new-password' })}
      <button class="btn btn-primary btn-block" type="submit">${t('recovery.set_password')}</button>
    </form>`, html`<a href="/forgot-password" data-link>${t('recovery.start_over')}</a>`);
  onSubmit(main.querySelector('form'), async (data) => {
    await api('recovery/complete', { method: 'POST', body: data });
    try { sessionStorage.removeItem('usg.rr'); } catch { /* ignore */ }
    state.user = null;
    toast(t('recovery.done'), 'success');
    navigate('/login');
  });
}

// ───────────── Account overview ─────────────
function accountNav(active) {
  const items = [['/account', 'user', 'nav.account_overview'], ['/account/security', 'shield', 'nav.security'], ['/account/tickets', 'ticket', 'nav.tickets'], ['/account/settings', 'settings', 'nav.settings']];
  return html`<nav class="tabs" aria-label="${t('nav.my_account')}">${items.map(([h, i, k]) => html`<a href="${h}" data-link class="${active === h ? 'on' : ''}" ${raw(active === h ? 'aria-current="page"' : '')}>${ic(i, { size: 18 })}<span>${t(k)}</span></a>`)}</nav>`;
}

export async function overview({ main }) {
  if (!requireLogin()) return;
  setTitle(t('nav.account_overview'));
  await refreshUser();
  if (!requireLogin()) return;
  const u = state.user;
  const tk = await api('tickets').catch(() => ({ items: [] }));
  main.innerHTML = html`<div class="container page">
    ${sectionHead(t('account.hello', { name: u.display_name }), { level: 1 })}
    ${accountNav('/account')}
    ${u.status === 'deletion_requested' ? html`<div class="notice card warn">${ic('alert', { size: 20 })}<p>${t('account.deletion_pending')}</p><button class="btn btn-ghost btn-sm" data-cancel-del>${t('account.cancel_deletion')}</button></div>` : ''}
    <div class="acct-grid">
      <section class="card id-card glass">
        <div class="id-top"><div class="avatar xl">${u.display_name.slice(0, 1).toUpperCase()}</div>
          <div><h2>${u.display_name}</h2><p class="muted">@${u.username}</p></div></div>
        <div class="uid-box"><span class="muted small">${t('account.uid')}</span>
          <div class="code-row"><code class="code-text big" translate="no">${u.uid}</code>
          <button type="button" class="btn btn-ghost btn-sm" data-copy="${u.uid}">${ic('copy', { size: 16 })}<span class="label">${t('giftcodes.copy')}</span></button></div>
          <p class="hint">${t('account.uid_hint')}</p></div>
      </section>
      <section class="card">
        <h2 class="card-title">${t('account.details')}</h2>
        <dl class="kv">
          <div><dt>${t('fields.display_name')}</dt><dd>${u.display_name}</dd></div>
          <div><dt>${t('fields.username')}</dt><dd>${u.username}</dd></div>
          <div><dt>${t('account.created')}</dt><dd>${formatDateTime(u.created_at)} <span class="muted small">(UTC ${u.created_at.slice(0, 10)})</span></dd></div>
          <div><dt>${t('account.status')}</dt><dd>${statusBadge(u.status)}</dd></div>
          <div><dt>${t('account.secondary')}</dt><dd>${u.secondary_password_set ? html`<span class="badge badge-ok">${ic('check', { size: 14 })} ${t('account.secondary_on')}</span>` : html`<a class="badge badge-warn" href="/account/security" data-link>${t('account.secondary_off')}</a>`}</dd></div>
          ${u.role ? html`<div><dt>${t('account.role')}</dt><dd><span class="badge">${t(`roles.${u.role}`)}</span></dd></div>` : ''}
        </dl>
      </section>
      <section class="card">
        <div class="row-between"><h2 class="card-title">${t('nav.tickets')}</h2><a class="btn btn-pill btn-sm" href="/account/tickets/new" data-link>${ic('plus', { size: 16 })} ${t('tickets.new')}</a></div>
        ${tk.items.length ? html`<ul class="link-list">${tk.items.slice(0, 4).map((x) => html`<li><a href="/account/tickets/${x.ref}" data-link><span><strong>${x.subject}</strong><span class="muted small"> · ${x.ref}</span></span>${ticketBadge(x.status)}</a></li>`)}</ul>`
          : html`<p class="muted">${t('tickets.none')}</p>`}
      </section>
      <section class="card">
        <h2 class="card-title">${t('nav.security')}</h2>
        <div class="stack"><a class="btn btn-ghost" href="/account/security" data-link>${ic('lock', { size: 18 })} ${t('security.change_password')}</a>
          <a class="btn btn-ghost" href="/account/security#secondary" data-link>${ic('key', { size: 18 })} ${t('security.secondary_title')}</a>
          <a class="btn btn-ghost" href="/account/settings" data-link>${ic('monitor', { size: 18 })} ${t('settings.sessions')}</a></div>
      </section>
    </div></div>`;
  main.querySelector('[data-copy]').addEventListener('click', (e) => copyText(u.uid, e.currentTarget));
  main.querySelector('[data-cancel-del]')?.addEventListener('click', async () => {
    await api('account/deletion', { method: 'DELETE' });
    await refreshUser(); toast(t('account.deletion_cancelled'), 'success'); navigate('/account', { replace: true });
  });
}

// ───────────── Security ─────────────
export async function security({ main }) {
  if (!requireLogin()) return;
  setTitle(t('nav.security'));
  const u = state.user;
  main.innerHTML = html`<div class="container page">
    ${sectionHead(t('nav.security'), { level: 1 })}
    ${accountNav('/account/security')}
    <div class="acct-grid two">
      <section class="card">
        <h2 class="card-title">${ic('lock', { size: 20 })} ${t('security.change_password')}</h2>
        <form class="form" data-pw novalidate>
          ${field({ name: 'current_password', label: t('fields.current_password'), type: 'password', required: true, autocomplete: 'current-password' })}
          ${field({ name: 'new_password', label: t('fields.new_password'), type: 'password', required: true, autocomplete: 'new-password', hint: t('hints.password') })}
          ${field({ name: 'confirm_password', label: t('fields.confirm_new_password'), type: 'password', required: true, autocomplete: 'new-password' })}
          <p class="hint">${t('security.change_password_note')}</p>
          <button class="btn btn-primary" type="submit">${t('security.update_password')}</button>
        </form>
      </section>
      <section class="card" id="secondary">
        <h2 class="card-title">${ic('key', { size: 20 })} ${t('security.secondary_title')}</h2>
        <p class="muted">${t('security.secondary_text')}</p>
        <p>${u.secondary_password_set ? html`<span class="badge badge-ok">${t('account.secondary_on')}</span>` : html`<span class="badge badge-warn">${t('account.secondary_off')}</span>`}</p>
        <form class="form" data-sec novalidate>
          ${field({ name: 'secondary_password', label: u.secondary_password_set ? t('security.new_secondary') : t('fields.secondary_password'), type: 'password', required: true, autocomplete: 'new-password', hint: t('hints.secondary') })}
          ${field({ name: 'confirm_password', label: t('fields.confirm_password'), type: 'password', required: true, autocomplete: 'new-password' })}
          <div class="notice small warn">${ic('alert', { size: 18 })}<p>${t('security.secondary_warning')}</p></div>
          <button class="btn btn-primary" type="submit">${u.secondary_password_set ? t('security.change_secondary') : t('security.set_secondary')}</button>
        </form>
      </section>
    </div></div>`;
  onSubmit(main.querySelector('[data-pw]'), async (data, form) => {
    await api('account/password', { method: 'POST', body: data });
    form.reset(); toast(t('security.password_updated'), 'success');
  });
  onSubmit(main.querySelector('[data-sec]'), async (data, form) => {
    await api('account/secondary-password', { method: 'POST', body: data });
    form.reset(); await refreshUser(); toast(t('security.secondary_saved'), 'success');
    navigate('/account/security', { replace: true });
  });
}

// ───────────── Settings ─────────────
export async function settings({ main }) {
  if (!requireLogin()) return;
  setTitle(t('nav.settings'));
  const u = state.user;
  const { sessions } = await api('account/sessions');
  main.innerHTML = html`<div class="container page">
    ${sectionHead(t('nav.settings'), { level: 1 })}
    ${accountNav('/account/settings')}
    <div class="acct-grid two">
      <section class="card"><h2 class="card-title">${t('settings.profile')}</h2>
        <form class="form" data-profile novalidate>
          ${field({ name: 'display_name', label: t('fields.display_name'), value: u.display_name, required: true, max: 32, hint: t('hints.display_name') })}
          <div class="field"><label>${t('fields.username')}</label><input value="${u.username}" disabled><p class="hint">${t('settings.username_locked')}</p></div>
          <div class="field"><label>${t('account.uid')}</label><input value="${u.uid}" disabled></div>
          <button class="btn btn-primary" type="submit">${t('common.save')}</button>
        </form></section>
      <section class="card"><h2 class="card-title">${t('settings.sessions')}</h2>
        <ul class="session-list">${sessions.map((s) => html`<li>${ic('monitor', { size: 18 })}<div><strong>${s.user_agent ? s.user_agent.slice(0, 60) : t('settings.unknown_device')}</strong>
          <span class="muted small">${t('settings.last_active')}: ${formatDateTime(s.last_seen_at)}</span></div>${s.current ? html`<span class="badge badge-ok">${t('settings.this_device')}</span>` : ''}</li>`)}</ul>
        <button class="btn btn-ghost" type="button" data-logout-others>${ic('logout', { size: 18 })} ${t('settings.logout_others')}</button>
      </section>
      <section class="card danger-zone"><h2 class="card-title">${t('settings.delete_title')}</h2>
        <p class="muted">${t('settings.delete_text')}</p>
        <button class="btn btn-danger" type="button" data-delete ${raw(u.status === 'deletion_requested' ? 'disabled' : '')}>${ic('trash', { size: 18 })} ${t('settings.delete_button')}</button>
      </section>
    </div></div>`;
  onSubmit(main.querySelector('[data-profile]'), async (data) => {
    await api('account/profile', { method: 'PUT', body: data });
    await refreshUser(); toast(t('common.saved'), 'success'); navigate('/account/settings', { replace: true });
  });
  main.querySelector('[data-logout-others]').addEventListener('click', async () => {
    try { await api('account/sessions/logout-others', { method: 'POST' }); toast(t('settings.logged_out_others'), 'success'); navigate('/account/settings', { replace: true }); }
    catch (e) { toast(errorText(e), 'error'); }
  });
  main.querySelector('[data-delete]').addEventListener('click', async () => {
    if (!(await confirmDialog(t('settings.delete_title'), t('settings.delete_confirm'), { danger: true, confirm: t('settings.delete_button') }))) return;
    try { await api('account/deletion', { method: 'POST' }); await refreshUser(); toast(t('settings.delete_requested'), 'success'); navigate('/account'); }
    catch (e) { toast(errorText(e), 'error'); }
  });
}

// ───────────── Support tickets ─────────────
export async function tickets({ main }) {
  if (!requireLogin()) return;
  setTitle(t('nav.tickets'));
  const { items } = await api('tickets');
  main.innerHTML = html`<div class="container page">
    ${sectionHead(t('nav.tickets'), { level: 1 })}
    ${accountNav('/account/tickets')}
    <div class="row-between"><p class="muted">${t('tickets.lead')}</p><a class="btn btn-primary" href="/account/tickets/new" data-link>${ic('plus', { size: 18 })} ${t('tickets.new')}</a></div>
    ${items.length ? html`<div class="table-wrap card"><table class="table"><thead><tr><th>${t('tickets.ref')}</th><th>${t('fields.subject')}</th><th>${t('fields.game')}</th><th>${t('tickets.status')}</th><th>${t('tickets.updated')}</th></tr></thead>
      <tbody>${items.map((x) => html`<tr><td><a href="/account/tickets/${x.ref}" data-link>${x.ref}</a></td><td>${x.subject}</td><td>${x.game_title || '—'}</td><td>${ticketBadge(x.status)}</td><td>${formatDate(x.updated_at)}</td></tr>`)}</tbody></table></div>`
      : emptyState(t('tickets.none'), t('tickets.none_text'), 'ticket')}
  </div>`;
}

export async function newTicket({ main }) {
  if (!requireLogin()) return;
  setTitle(t('tickets.new'));
  const games = await api('games?per=24').catch(() => ({ items: [] }));
  const cats = ['account', 'bug', 'technical', 'purchase', 'report', 'other'];
  main.innerHTML = html`<div class="container page narrow">
    <a class="back" href="/account/tickets" data-link>${ic('arrowLeft', { size: 18 })} ${t('nav.tickets')}</a>
    <section class="card">${sectionHead(t('tickets.new'), { level: 1 })}
    <form class="form" novalidate>
      <div class="form-grid">
        ${field({ name: 'game_id', label: t('fields.game'), type: 'select', options: [{ value: '', label: t('tickets.no_game') }, ...games.items.map((g) => ({ value: g.id, label: g.title }))] })}
        ${field({ name: 'category', label: t('fields.category'), type: 'select', required: true, options: cats.map((c) => ({ value: c, label: t(`tickets.cat_${c}`) })) })}
      </div>
      ${field({ name: 'subject', label: t('fields.subject'), required: true, max: 120 })}
      ${field({ name: 'description', label: t('fields.description'), type: 'textarea', required: true, max: 5000, rows: 7, hint: t('hints.description') })}
      ${field({ name: 'ingame_uid', label: t('fields.ingame_uid'), max: 40, hint: t('hints.ingame_uid') })}
      <div class="notice small">${ic('shield', { size: 18 })}<p>${t('tickets.never_share')}</p></div>
      <button class="btn btn-primary" type="submit">${t('tickets.submit')}</button>
    </form></section></div>`;
  onSubmit(main.querySelector('form'), async (data) => {
    const r = await api('tickets', { method: 'POST', body: data });
    toast(t('tickets.created', { ref: r.ref }), 'success');
    navigate(`/account/tickets/${r.ref}`);
  });
}

export function messageList(messages) {
  return html`<ol class="thread">${messages.map((m) => html`<li class="msg ${m.is_staff ? 'staff' : 'me'}">
    <div class="msg-head"><strong>${m.is_staff ? html`${ic('shield', { size: 14 })} ${m.author}` : m.author}</strong><span class="muted small">${formatDateTime(m.created_at)}</span></div>
    <div class="msg-body">${m.body.split('\n').map((l, i) => html`${i ? raw('<br>') : ''}${l}`)}</div></li>`)}</ol>`;
}

export async function ticketDetail({ main, params }) {
  if (!requireLogin()) return;
  const { ticket: tk, messages } = await api(`tickets/${params[0]}`);
  setTitle(tk.subject);
  main.innerHTML = html`<div class="container page narrow">
    <a class="back" href="/account/tickets" data-link>${ic('arrowLeft', { size: 18 })} ${t('nav.tickets')}</a>
    <section class="card">
      <div class="row-between"><div><p class="muted small">${tk.ref} · ${t(`tickets.cat_${tk.category}`)}${tk.game_title ? ` · ${tk.game_title}` : ''}${tk.ingame_uid ? ` · ${t('fields.ingame_uid')}: ${tk.ingame_uid}` : ''}</p><h1 class="h2">${tk.subject}</h1></div>${ticketBadge(tk.status)}</div>
      ${messageList(messages)}
      ${tk.status === 'closed' ? html`<p class="muted">${t('tickets.closed_note')}</p>` : html`
        <form class="form" novalidate>${field({ name: 'body', label: t('tickets.reply'), type: 'textarea', required: true, rows: 4, max: 5000 })}
        <div class="row-between"><button class="btn btn-ghost" type="button" data-close-ticket>${t('tickets.close')}</button><button class="btn btn-primary" type="submit">${t('tickets.send')}</button></div></form>`}
    </section></div>`;
  const form = main.querySelector('form');
  if (form) {
    onSubmit(form, async (data) => { await api(`tickets/${tk.ref}/messages`, { method: 'POST', body: data }); navigate(location.pathname, { replace: true }); });
    main.querySelector('[data-close-ticket]').addEventListener('click', async () => {
      if (!(await confirmDialog(t('tickets.close'), t('tickets.close_confirm')))) return;
      await api(`tickets/${tk.ref}/close`, { method: 'POST' });
      navigate(location.pathname, { replace: true });
    });
  }
}

export { formatDate };
