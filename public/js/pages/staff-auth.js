// Staff sign-in and first-Owner setup for the admin panel (admin.unisoftgo.com).
// The public website has no player accounts, no sign-up and no sign-in.
import { t } from '../i18n.js';
import { html, ic, api, field, onSubmit, toast } from '../ui.js';
import { state, setTitle, navigate, refreshUser, isAdminHost } from '../app.js';

const home = () => (isAdminHost() ? '/' : '/admin');
const safeNext = (n) => (n && n.startsWith('/') && !n.startsWith('//') && !n.startsWith('/\\') ? n : home());

const authShell = (title, sub, body, footer = '') => html`<div class="container page auth-page">
  <div class="auth-card card glass">
    <div class="auth-head"><span class="tile-ico sky">${ic('shield')}</span><h1>${title}</h1>${sub ? html`<p class="muted">${sub}</p>` : ''}</div>
    ${body}
    ${footer ? html`<div class="auth-foot">${footer}</div>` : ''}
  </div></div>`;

const backToSite = () => html`<a href="${state.site.mode === 'all' ? '/' : state.site.public_url}">${t('admin.back_to_site')}</a>`;

export async function login({ main, query }) {
  setTitle(t('admin.login_title'));
  const next = safeNext(query.get('next'));
  if (state.user) return navigate(next, { replace: true });
  main.innerHTML = authShell(t('admin.login_title'), t('admin.login_sub'), html`
    <form class="form" novalidate>
      ${field({ name: 'username', label: t('fields.username'), required: true, autocomplete: 'username', attrs: 'autocapitalize="none" spellcheck="false"' })}
      ${field({ name: 'password', label: t('fields.password'), type: 'password', required: true, autocomplete: 'current-password' })}
      <p class="muted small">${t('admin.forgot_hint')}</p>
      <button class="btn btn-primary btn-block" type="submit">${t('nav.login')}</button>
    </form>`, html`${backToSite()} · <a href="${isAdminHost() ? '/setup' : '/admin/setup'}" data-link>${t('admin.setup_link')}</a>`);
  onSubmit(main.querySelector('form'), async (data) => {
    await api('auth/login', { method: 'POST', body: data });
    await refreshUser();
    toast(t('auth.signed_in'), 'success');
    navigate(next);
  });
}

/** First Owner account: needs the OWNER_BOOTSTRAP_TOKEN secret and only works while no Owner exists. */
export async function setup({ main }) {
  setTitle(t('admin.setup_title'));
  if (state.user) return navigate(home(), { replace: true });
  main.innerHTML = authShell(t('admin.setup_title'), t('admin.setup_sub'), html`
    <form class="form" novalidate>
      ${field({ name: 'token', label: t('admin.bootstrap_token'), type: 'password', required: true, autocomplete: 'off', hint: t('admin.bootstrap_hint') })}
      ${field({ name: 'display_name', label: t('fields.display_name'), required: true, max: 32, autocomplete: 'nickname' })}
      ${field({ name: 'username', label: t('fields.username'), required: true, max: 24, autocomplete: 'username', hint: t('hints.username'), attrs: 'autocapitalize="none" spellcheck="false"' })}
      ${field({ name: 'password', label: t('fields.password'), type: 'password', required: true, autocomplete: 'new-password', hint: t('hints.password') })}
      ${field({ name: 'confirm_password', label: t('fields.confirm_password'), type: 'password', required: true, autocomplete: 'new-password' })}
      <button class="btn btn-primary btn-block" type="submit">${t('admin.setup_submit')}</button>
    </form>`, backToSite());
  onSubmit(main.querySelector('form'), async (data) => {
    await api('admin/bootstrap', { method: 'POST', body: data });
    await refreshUser();
    toast(t('admin.bootstrap_done'), 'success');
    navigate(home());
  });
}
