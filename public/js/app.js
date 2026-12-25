import { setLocale, t, lang, pick, resolveLocale } from './i18n.js';
import { html, raw, ic, api, modal, toast, errorText, setReauthHandler, field, esc, withFlag } from './ui.js';
import * as pub from './pages/public.js';
import * as staffAuth from './pages/staff-auth.js';
import { BUILD_VERSION, LOCALE_URLS } from './build-info.js';

export const state = { user: undefined, settings: {}, homeCache: null, site: { mode: 'public', public_url: 'https://unisoftgo.com', admin_url: 'https://admin.unisoftgo.com' } };
export const isAdminHost = () => state.site.mode === 'admin';
// After a new deployment the previous build's files are gone. A page that was opened before the deploy
// and now lazily loads a module or a locale file reloads once to pick up the new build.
const RELOAD_KEY = 'usg.stale_reload';
function reloadForNewBuild(err) {
  let tried = null;
  try { tried = sessionStorage.getItem(RELOAD_KEY); } catch { /* storage blocked */ }
  if (tried === BUILD_VERSION) throw err; // already reloaded once for this build: show the error instead
  try { sessionStorage.setItem(RELOAD_KEY, BUILD_VERSION); } catch { throw err; }
  location.reload();
  return new Promise(() => {}); // the page is going away
}
const loadAdmin = async (ctx) => (await import('./pages/admin.js').catch(reloadForNewBuild)).admin(ctx);

const LOGO = (cls = '') => raw(`<picture><source type="image/webp" srcset="/assets/brand/unisoftgo-logo-480.webp 480w, /assets/brand/unisoftgo-logo-960.webp 960w" sizes="(min-width: 1024px) 200px, 150px"><img class="brand-logo ${cls}" src="/assets/brand/unisoftgo-logo-480.png" alt="UniSoftGo" width="480" height="162" decoding="async"></picture>`);
export const logo = LOGO;

// ───────────── Routes ─────────────
const ROUTES = [
  [/^\/$/, pub.home, 'home'],
  [/^\/games\/?$/, pub.games, 'games'],
  [/^\/games\/([a-z0-9-]+)\/?$/, pub.gameDetail, 'games'],
  [/^\/news\/?$/, pub.news, 'news'],
  [/^\/news\/([a-z0-9-]+)\/?$/, pub.newsDetail, 'news'],
  [/^\/events\/?$/, pub.events, 'events'],
  [/^\/events\/([a-z0-9-]+)\/?$/, pub.eventDetail, 'events'],
  [/^\/giftcodes\/?$/, pub.giftcodes, 'giftcodes'],
  [/^\/help\/?$/, pub.help, 'help'],
  [/^\/help\/([a-z0-9-]+)\/?$/, pub.helpArticle, 'help'],
  [/^\/faq\/?$/, pub.faq, 'help'],
  [/^\/support\/?$/, pub.support, 'help'],
  [/^\/(about|contact|privacy|terms|data-deletion)\/?$/, pub.staticPage, ''],
];
// Local development (SITE_MODE=all) serves the staff panel under /admin as well.
const DEV_ADMIN_ROUTES = [
  [/^\/admin\/login\/?$/, staffAuth.login, 'admin'],
  [/^\/admin\/setup\/?$/, staffAuth.setup, 'admin'],
  [/^\/admin(\/.*)?$/, loadAdmin, 'admin'],
];

// admin.unisoftgo.com: the whole host is the staff panel (paths have no /admin prefix).
const ADMIN_HOST_ROUTES = [
  [/^\/login\/?$/, staffAuth.login, 'admin'],
  [/^\/setup\/?$/, staffAuth.setup, 'admin'],
  [/^\/.*$/, loadAdmin, 'admin'],
];

const NAV_MAIN = [
  ['/', 'home', 'nav.home'],
  ['/games', 'gamepad', 'nav.games'],
  ['/giftcodes', 'gift', 'nav.giftcodes'],
  ['/news', 'news', 'nav.news'],
  ['/help', 'lifebuoy', 'nav.help_short'],
];
const NAV_DESKTOP = [['/', 'nav.home'], ['/games', 'nav.games'], ['/news', 'nav.news'], ['/events', 'nav.events'], ['/giftcodes', 'nav.giftcodes'], ['/help', 'nav.help']];

let currentSection = '';
let renderToken = 0;

export function navigate(path, { replace = false } = {}) {
  if (replace) history.replaceState({}, '', path); else history.pushState({}, '', path);
  render();
}

async function render() {
  const token = ++renderToken;
  const main = document.getElementById('main');
  const { pathname, searchParams } = new URL(location.href);
  // The staff panel lives on its own domain; send /admin links on the public site there.
  if (state.site.mode === 'public' && /^\/admin(\/|$)/.test(pathname)) {
    location.replace(state.site.admin_url.replace(/\/$/, '') + (pathname.replace(/^\/admin/, '') || '/') + location.search);
    return;
  }
  let match = null;
  const table = isAdminHost() ? ADMIN_HOST_ROUTES : state.site.mode === 'all' ? [...ROUTES, ...DEV_ADMIN_ROUTES] : ROUTES;
  for (const [re, page, section] of table) {
    const m = pathname.match(re);
    if (m) { match = { page, section, params: m.slice(1) }; break; }
  }
  currentSection = match?.section ?? '';
  renderChrome();
  closeDrawer();
  document.body.classList.toggle('is-admin', currentSection === 'admin');
  document.body.classList.toggle('admin-host', isAdminHost());
  if (!match) {
    main.innerHTML = notFound();
    setTitle(t('errors.not_found_title'));
    return;
  }
  main.setAttribute('aria-busy', 'true');
  try {
    await match.page({ main, params: match.params, query: searchParams, isCurrent: () => token === renderToken });
  } catch (e) {
    if (token !== renderToken) return;
    if (e?.status === 404) main.innerHTML = notFound();
    else main.innerHTML = html`<section class="container page"><div class="empty card"><div class="empty-ico">${ic('alert', { size: 28 })}</div><h1>${t('errors.load_failed_title')}</h1><p class="muted">${errorText(e)}</p><button class="btn btn-primary" type="button" data-reload>${t('common.retry')}</button></div></section>`;
    console.error(e);
  } finally {
    main.removeAttribute('aria-busy');
  }
  if (token === renderToken && !location.hash) window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}

export const SITE_URL = 'https://unisoftgo.com';

export function setTitle(title) {
  document.title = title ? `${title} · UniSoftGo` : t('meta.title');
  // Canonical URL always points at the production domain (no query strings).
  const url = SITE_URL + location.pathname;
  document.querySelector('link[rel="canonical"]')?.setAttribute('href', url);
  document.querySelector('meta[property="og:url"]')?.setAttribute('content', url);
}

const notFound = () => html`<section class="container page"><div class="empty card">
  <div class="empty-ico">${ic('flag', { size: 28 })}</div><h1>${t('errors.not_found_title')}</h1>
  <p class="muted">${t('errors.not_found_text')}</p><a class="btn btn-primary" href="/" data-link>${t('nav.home')}</a></div></section>`;

// ───────────── Chrome: header, nav, footer, drawer ─────────────
function isActive(href) {
  const p = location.pathname;
  return href === '/' ? p === '/' : p === href || p.startsWith(href + '/');
}

// VI / EN switch (two buttons; the active one is marked with aria-pressed).
const langSwitch = (cls = '') => html`<div class="lang-switch ${cls}" role="group" aria-label="${t('common.language')}">
  ${['vi', 'en'].map((l) => html`<button type="button" data-lang="${l}" aria-pressed="${lang() === l}" lang="${l}" title="${l === 'vi' ? 'Tiếng Việt' : 'English'}">${l.toUpperCase()}</button>`)}</div>`;

function renderAdminChrome() {
  const dark = document.documentElement.dataset.theme === 'dark';
  const u = state.user;
  document.getElementById('site-header').innerHTML = html`<div class="header-inner container wide">
    <a class="brand" href="${isAdminHost() ? '/' : '/admin'}" data-link aria-label="${t('nav.admin')}">${LOGO()}<span class="admin-chip">${ic('shield', { size: 14 })}<span class="chip-text">Admin</span></span></a>
    <div class="header-actions">
      <a class="btn btn-ghost btn-sm hide-sm" href="${isAdminHost() ? state.site.public_url : '/'}" target="_blank" rel="noopener">${ic('external', { size: 16 })} ${t('admin.view_site')}</a>
      ${langSwitch()}
      <button type="button" class="icon-btn" data-theme-toggle aria-label="${dark ? t('common.light_mode') : t('common.dark_mode')}">${ic(dark ? 'sun' : 'moon')}</button>
      ${u ? html`<button type="button" class="icon-btn icon-btn-solid" data-logout aria-label="${t('nav.logout')}" title="${t('nav.logout')}">${ic('logout')}</button>` : ''}
    </div></div>`;
  document.getElementById('bottom-nav').innerHTML = '';
  document.getElementById('site-footer').innerHTML = '';
  document.getElementById('drawer').innerHTML = '';
}

function renderChrome() {
  if (isAdminHost() || currentSection === 'admin') return renderAdminChrome();
  const header = document.getElementById('site-header');
  const dark = document.documentElement.dataset.theme === 'dark';
  header.innerHTML = html`<div class="header-inner container">
    <a class="brand" href="/" data-link aria-label="${t('nav.home_aria')}">${LOGO()}</a>
    <nav class="desk-nav" aria-label="${t('nav.primary')}">
      ${NAV_DESKTOP.map(([href, key]) => html`<a href="${href}" data-link class="${isActive(href) ? 'active' : ''}" ${raw(isActive(href) ? 'aria-current="page"' : '')}>${t(key)}</a>`)}
    </nav>
    <div class="header-actions">
      <button type="button" class="icon-btn" data-search aria-label="${t('common.search')}">${ic('search')}</button>
      ${langSwitch()}
      <button type="button" class="icon-btn hide-xs" data-theme-toggle aria-label="${dark ? t('common.light_mode') : t('common.dark_mode')}">${ic(dark ? 'sun' : 'moon')}</button>
      <button type="button" class="icon-btn icon-btn-solid" data-drawer aria-label="${t('nav.menu')}" aria-expanded="false" aria-controls="drawer">${ic('menu')}</button>
    </div>
  </div>`;

  const bottom = document.getElementById('bottom-nav');
  bottom.innerHTML = html`<div class="bottom-inner">${NAV_MAIN.map(([href, iconName, key], i) => i === 2
    ? html`<a href="${href}" data-link class="fab-item ${isActive(href) ? 'active' : ''}" ${raw(isActive(href) ? 'aria-current="page"' : '')}><span class="fab">${ic(iconName, { size: 28 })}</span><span class="lbl">${t(key)}</span></a>`
    : html`<a href="${href}" data-link class="${isActive(href) ? 'active' : ''}" ${raw(isActive(href) ? 'aria-current="page"' : '')}>${ic(iconName, { size: 24 })}<span class="lbl">${t(key)}</span></a>`)}</div>`;

  document.getElementById('site-footer').innerHTML = footer();
  document.getElementById('drawer').innerHTML = drawer();
}

const SOCIAL = [['fanpage_url', 'facebook', 'Facebook'], ['social_youtube', 'youtube', 'YouTube'], ['social_x', 'xLogo', 'X'],
  ['social_discord', 'discord', 'Discord'], ['social_tiktok', 'tiktok', 'TikTok'], ['social_instagram', 'instagram', 'Instagram']];

function footer() {
  const s = state.settings;
  const group = (title, links) => html`<nav class="foot-group" aria-label="${title}"><h3>${title}</h3><ul>${links.map(([h, k]) => html`<li><a href="${h}" data-link>${t(k)}</a></li>`)}</ul></nav>`;
  const socials = SOCIAL.filter(([k]) => s[k]);
  return html`<div class="foot-glow" aria-hidden="true"></div><div class="container foot">
    <div class="foot-top">
      <section class="foot-about" aria-label="${t('footer.about_title')}">
        <a class="brand foot-brand" href="/" data-link aria-label="${t('nav.home_aria')}">${LOGO()}</a>
        <div class="foot-copy">
          <h3>${t('footer.about_title')}</h3>
          <p>${withFlag(t('footer.about_text'))}</p>
        </div>
        <div class="foot-copy foot-play">
          <h3>${t('footer.play_title')}</h3>
          <p>${t('footer.play_text')}</p>
        </div>
      </section>
      <div class="foot-links">
        ${group(t('footer.explore'), [['/games', 'nav.games'], ['/news', 'nav.news'], ['/events', 'nav.events'], ['/giftcodes', 'nav.giftcodes']])}
        ${group(t('footer.support'), [['/help', 'nav.help'], ['/support', 'nav.support'], ['/faq', 'nav.faq'], ['/contact', 'nav.contact']])}
        ${group(t('footer.legal'), [['/privacy', 'nav.privacy'], ['/terms', 'nav.terms'], ['/data-deletion', 'nav.data_deletion'], ['/about', 'nav.about']])}
        ${socials.length || s.contact_email ? html`<div class="foot-group"><h3>${t('footer.follow')}</h3><ul>
          ${socials.map(([k, icon, name]) => html`<li><a href="${s[k]}" target="_blank" rel="noopener noreferrer">${ic(icon, { size: 16 })} ${name}</a></li>`)}
          ${s.contact_email ? html`<li><a href="mailto:${s.contact_email}">${ic('mail', { size: 16 })} ${s.contact_email}</a></li>` : ''}
        </ul></div>` : ''}
      </div>
    </div>
    <div class="foot-bottom"><p>${t('footer.copyright')}</p></div>
  </div>`;
}

function drawer() {
  const dark = document.documentElement.dataset.theme === 'dark';
  const link = (href, iconName, key) => html`<a href="${href}" data-link class="drawer-link">${ic(iconName, { size: 20 })}<span>${t(key)}</span>${ic('chevronRight', { size: 18, cls: 'chev' })}</a>`;
  return html`<div class="drawer-panel glass" role="dialog" aria-modal="true" aria-label="${t('nav.menu')}">
    <div class="drawer-head">${LOGO('sm')}<button type="button" class="icon-btn sm" data-drawer-close aria-label="${t('common.close')}">${ic('x', { size: 18 })}</button></div>
    <nav class="drawer-nav" aria-label="${t('nav.secondary')}">
      <p class="drawer-label">${t('nav.explore')}</p>
      ${link('/games', 'gamepad', 'nav.games')}${link('/news', 'news', 'nav.news')}${link('/events', 'calendar', 'nav.events')}${link('/giftcodes', 'gift', 'nav.giftcodes')}
      <p class="drawer-label">${t('footer.support')}</p>
      ${link('/help', 'lifebuoy', 'nav.help')}${link('/support', 'ticket', 'nav.support')}${link('/faq', 'help', 'nav.faq')}
      <p class="drawer-label">${t('nav.company')}</p>
      ${link('/about', 'info', 'nav.about')}${link('/contact', 'mail', 'nav.contact')}
    </nav>
    <div class="drawer-foot">
      <div class="drawer-lang"><span class="muted small">${t('common.language')}</span>${langSwitch()}</div>
      <button type="button" class="btn btn-ghost" data-theme-toggle>${ic(dark ? 'sun' : 'moon', { size: 18 })} ${dark ? t('common.light_mode') : t('common.dark_mode')}</button>
    </div>
  </div>`;
}

function openDrawer() {
  const d = document.getElementById('drawer');
  d.hidden = false;
  requestAnimationFrame(() => d.classList.add('open'));
  document.querySelector('[data-drawer]')?.setAttribute('aria-expanded', 'true');
  d.querySelector('a,button')?.focus();
}
function closeDrawer() {
  const d = document.getElementById('drawer');
  if (!d || d.hidden) return;
  d.classList.remove('open');
  document.querySelector('[data-drawer]')?.setAttribute('aria-expanded', 'false');
  setTimeout(() => { d.hidden = true; }, 220);
}

// ───────────── Search overlay ─────────────
async function openSearch() {
  await modal({
    title: t('search.title'),
    body: html`<form class="search-form" role="search"><div class="search-box">${ic('search', { size: 20 })}<input type="search" name="q" placeholder="${t('search.placeholder')}" aria-label="${t('search.placeholder')}" autocomplete="off"></div></form><div class="search-results" aria-live="polite"></div>`,
    actions: [],
    onOpen: (wrap) => {
      const input = wrap.querySelector('input');
      const out = wrap.querySelector('.search-results');
      let timer;
      const run = async () => {
        const q = input.value.trim();
        if (q.length < 2) { out.innerHTML = html`<p class="muted">${t('search.hint')}</p>`; return; }
        try {
          const [g, h] = await Promise.all([api(`games?q=${encodeURIComponent(q)}&per=6`), api(`help?q=${encodeURIComponent(q)}`)]);
          const items = [
            ...g.items.map((x) => html`<a class="result" href="/games/${x.slug}" data-link>${ic('gamepad', { size: 18 })}<span>${x.title}</span></a>`),
            ...h.items.slice(0, 6).map((x) => html`<a class="result" href="/help/${x.slug}" data-link>${ic('help', { size: 18 })}<span>${pick(x, 'title')}</span></a>`),
          ];
          out.innerHTML = items.length ? html`${items}` : html`<p class="muted">${t('search.none')}</p>`;
        } catch (e) { out.innerHTML = html`<p class="muted">${errorText(e)}</p>`; }
      };
      input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 250); });
      wrap.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); run(); });
      out.addEventListener('click', (e) => { if (e.target.closest('a')) wrap.querySelector('[data-close]').click(); });
      run();
    },
  });
}

// ───────────── Re-authentication prompt ─────────────
setReauthHandler(() => modal({
  title: t('reauth.title'),
  body: html`<p class="muted">${t('reauth.text')}</p><form data-reauth>${field({ name: 'password', label: t('fields.current_password'), type: 'password', autocomplete: 'current-password', required: true })}</form>`,
  actions: [
    { label: t('common.cancel'), value: false },
    {
      label: t('reauth.confirm'), kind: 'btn-primary',
      handler: async (wrap) => {
        const pw = wrap.querySelector('input[name=password]').value;
        try { await api('auth/reauth', { method: 'POST', body: { password: pw }, retry: false }); return true; }
        catch (e) { toast(errorText(e), 'error'); return false; }
      },
    },
  ],
  onOpen: (wrap) => wrap.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); wrap.querySelector('[data-action="1"]').click(); }),
}));

// ───────────── Session state ─────────────
export async function refreshUser() {
  try { state.user = (await api('auth/me')).user; } catch { state.user = null; }
  return state.user;
}

export async function logout() {
  try { await api('auth/logout', { method: 'POST' }); } catch { /* ignore */ }
  state.user = null;
  toast(t('auth.logged_out'), 'success');
  navigate(isAdminHost() ? '/login' : '/admin/login');
}

// ───────────── Theme ─────────────
const THEME_KEY = 'usg.theme';
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#071428' : '#F3F6FB');
}
function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch { /* ignore */ }
  applyTheme(saved === 'dark' || saved === 'light' ? saved : (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
}
function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  try { localStorage.setItem(THEME_KEY, next); } catch { /* ignore */ }
  renderChrome();
}

// ───────────── Global events ─────────────
function wireGlobal() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-link]');
    if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && a.target !== '_blank') {
      const url = new URL(a.href, location.origin);
      if (url.origin === location.origin) { e.preventDefault(); if (url.pathname + url.search !== location.pathname + location.search) navigate(url.pathname + url.search); else closeDrawer(); return; }
    }
    if (e.target.closest('[data-theme-toggle]')) { toggleTheme(); return; }
    if (e.target.closest('[data-search]')) { openSearch(); return; }
    if (e.target.closest('[data-drawer]')) { openDrawer(); return; }
    if (e.target.closest('[data-drawer-close]') || e.target.id === 'drawer') { closeDrawer(); return; }
    if (e.target.closest('[data-logout]')) { logout(); return; }
    const lb = e.target.closest('[data-lang]');
    if (lb) { changeLanguage(lb.dataset.lang); return; }
    if (e.target.closest('[data-reload]')) { location.reload(); return; }
    const pw = e.target.closest('[data-pw-toggle]');
    if (pw) {
      const input = pw.parentElement.querySelector('input');
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      pw.innerHTML = ic(show ? 'eyeOff' : 'eye', { size: 18 }).s;
      pw.setAttribute('aria-label', show ? t('common.hide_password') : t('common.show_password'));
    }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });
  window.addEventListener('popstate', render);
}

// ───────────── Language ─────────────
// Website: English by default. Admin panel: Vietnamese by default. Each remembers its own choice.
const usesAdminLang = () => isAdminHost() || (state.site.mode === 'all' && /^\/admin(\/|$)/.test(location.pathname));
const langKey = () => (usesAdminLang() ? 'usg.admin_lang' : 'usg.lang');
const loadLocale = async (l) => {
  try {
    const res = await fetch(LOCALE_URLS[l] || LOCALE_URLS.en);
    if (!res.ok) throw new Error(`locale ${l}: HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    return reloadForNewBuild(err);
  }
};

function applyDocumentLanguage() {
  document.documentElement.lang = lang();
  const skip = document.querySelector('.skip-link');
  if (skip) skip.textContent = t('common.skip');
  if (!isAdminHost()) {
    document.querySelector('meta[name="description"]')?.setAttribute('content', t('meta.description'));
  }
}

async function changeLanguage(next) {
  const l = await setLocale(resolveLocale(next), loadLocale);
  try { localStorage.setItem(langKey(), l); } catch { /* private mode */ }
  applyDocumentLanguage();
  await render();
}

async function boot() {
  initTheme();
  wireGlobal();
  const settings = await api('settings').catch(() => ({ settings: {} }));
  state.settings = settings.settings || {};
  if (settings.site) state.site = settings.site;
  let saved = null;
  try { saved = localStorage.getItem(langKey()); } catch { /* ignore */ }
  await setLocale(resolveLocale(saved, usesAdminLang() ? 'vi' : 'en'), loadLocale);
  applyDocumentLanguage();
  // Only the staff panel has sign-in; the public website never asks who you are.
  if (state.site.mode === 'public') state.user = null; else await refreshUser();
  if (isAdminHost()) document.title = 'UniSoftGo Admin';
  await render();
  document.documentElement.classList.add('ready');
}

boot();
export { esc };
