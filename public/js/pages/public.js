import { t, pick, formatDate, formatDateTime } from '../i18n.js';
import { html, raw, ic, api, sectionHead, emptyState, skeleton, textBlock, safeUrl, copyText, pager, esc } from '../ui.js';
import { state, setTitle, logo } from '../app.js';
import { LEGAL } from '../legal.js';

const genresOf = (g) => String(g.genres || '').split(',').map((s) => s.trim()).filter(Boolean);
const PLATFORM_ICON = { ios: 'phone', android: 'phone', pc: 'monitor', web: 'globe' };
const releaseLabel = (s) => t(`release.${s}`);

function cover(g, cls = '') {
  const src = safeUrl(g.cover_url || g.banner_url || g.logo_url);
  return src
    ? html`<img class="${cls}" src="${src}" alt="" loading="lazy" decoding="async">`
    : html`<div class="${cls} art-fallback" aria-hidden="true">${ic('gamepad', { size: 44 })}<span>${g.title}</span></div>`;
}

function gameCard(g) {
  return html`<a class="game-card" href="/games/${g.slug}" data-link>
    <div class="game-art">${cover(g)}${g.is_new ? html`<span class="badge badge-new">${t('common.new')}</span>` : ''}</div>
    <h3>${g.title}</h3>
    <p class="muted dotted">${genresOf(g).join(' • ') || releaseLabel(g.release_status)}</p>
  </a>`;
}

/** Wide spotlight card, used when exactly one game is published (portrait: stacked, landscape/wide: side by side). */
function spotlightCard(g) {
  const plats = String(g.platforms || '').split(',').map((p) => p.trim()).filter(Boolean);
  return html`<a class="spotlight card" href="/games/${g.slug}" data-link>
    <div class="spot-art">${cover(g)}${g.is_new ? html`<span class="badge badge-new">${t('common.new')}</span>` : ''}</div>
    <div class="spot-body">
      <span class="badge badge-muted">${releaseLabel(g.release_status)}</span>
      <h3>${g.title}</h3>
      ${genresOf(g).length ? html`<p class="muted dotted">${genresOf(g).join(' • ')}</p>` : ''}
      ${plats.length ? html`<div class="plats">${plats.map((p) => html`<span class="badge badge-muted">${ic(PLATFORM_ICON[p] || 'gamepad', { size: 14 })} ${t(`platform.${p}`)}</span>`)}</div>` : ''}
      <span class="btn btn-primary btn-sm spot-cta">${t('home.details')} ${ic('arrowRight', { size: 16 })}</span>
    </div></a>`;
}
const gamesBlock = (list) => (list.length === 1 ? spotlightCard(list[0]) : html`${list.map(gameCard)}`);

function newsCard(n, { big = false } = {}) {
  const img = safeUrl(n.image_url);
  return html`<a class="news-card ${big ? 'big' : ''}" href="/news/${n.slug}" data-link>
    ${img ? html`<img src="${img}" alt="" loading="lazy" decoding="async">` : html`<div class="news-fallback" aria-hidden="true">${ic('news', { size: 40 })}</div>`}
    <div class="news-shade"></div>
    <div class="news-body">
      <div class="news-meta">${n.featured ? html`<span class="badge badge-glass badge-featured">${ic('sparkles', { size: 13 })} ${t('news.featured')}</span>` : ''}<span class="badge badge-glass">${t(`news_cat.${n.category}`)}</span><span>${formatDate(n.publish_at || n.created_at)}</span></div>
      <h3>${pick(n, 'title')}</h3>
      ${pick(n, 'summary') ? html`<p>${pick(n, 'summary')}</p>` : ''}
    </div></a>`;
}

function eventCard(e) {
  const img = safeUrl(e.banner_url);
  return html`<a class="event-card card" href="/events/${e.slug}" data-link>
    <div class="event-art">${img ? html`<img src="${img}" alt="" loading="lazy">` : html`<div class="news-fallback">${ic('calendar', { size: 34 })}</div>`}</div>
    <div class="event-body">${e.event_type ? html`<span class="badge badge-muted">${t(`event_type.${e.event_type}`)}</span>` : ''}<h3>${pick(e, 'title')}</h3>
      <p class="muted small">${ic('clock', { size: 15 })} ${eventRange(e)}</p>${e.game_title ? html`<p class="muted small">${e.game_title}</p>` : ''}</div></a>`;
}
const eventRange = (e) => [e.starts_at && formatDate(e.starts_at), e.ends_at && formatDate(e.ends_at)].filter(Boolean).join(' – ') || t('events.ongoing');

export function codeCard(c, { showGame = true } = {}) {
  const expired = c.expires_at && Date.parse(c.expires_at) < Date.now();
  const gLogo = safeUrl(c.game_logo);
  return html`<article class="code-card card ${expired ? 'is-expired' : ''}">
    ${showGame ? html`<div class="code-game">${gLogo ? html`<img src="${gLogo}" alt="" loading="lazy">` : html`<span class="code-game-ico">${ic('gamepad', { size: 18 })}</span>`}<span>${c.game_title}</span>
      <span class="badge ${expired ? 'badge-muted' : 'badge-ok'}">${expired ? t('giftcodes.status_expired') : t('giftcodes.status_active')}</span></div>` : ''}
    <h3>${pick(c, 'title')}</h3>
    <div class="code-row"><code class="code-text" translate="no">${c.code}</code>
      <button type="button" class="btn btn-primary btn-sm" data-copy="${c.code}">${ic('copy', { size: 16 })}<span class="label">${t('giftcodes.copy')}</span></button></div>
    ${pick(c, 'description') ? html`<p class="small">${pick(c, 'description')}</p>` : ''}
    ${pick(c, 'instructions') ? html`<details class="howto"><summary>${t('giftcodes.how_to_redeem')}</summary>${textBlock(pick(c, 'instructions'))}</details>` : ''}
    <p class="code-dates muted small"><span>${t('giftcodes.published')}: ${formatDate(c.publish_at || c.created_at)}</span>
      <span>${t('giftcodes.expires')}: ${c.expires_at ? formatDate(c.expires_at) : t('giftcodes.no_expiry')}</span></p>
  </article>`;
}

function wireCopy(root) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-copy]');
    if (b) copyText(b.dataset.copy, b);
  });
}

// ───────────── Home (layout mirrors docs/DESIGN_CONCEPT.md) ─────────────
export async function home({ main, isCurrent }) {
  setTitle('');
  if (!state.homeCache) main.innerHTML = html`<div class="container page">${skeleton(4)}</div>`;
  const data = state.homeCache || await api('home');
  state.homeCache = data;
  if (!isCurrent()) return;
  const featured = data.games.filter((g) => g.featured && safeUrl(g.banner_url));
  const genres = [...new Set(data.games.flatMap(genresOf))].slice(0, 6);

  const slides = [
    html`<div class="hero-slide hero-brand">
      <div class="hero-bg" aria-hidden="true"><span class="orb o1"></span><span class="orb o2"></span><span class="grid-lines"></span></div>
      <div class="hero-copy"><p class="eyebrow">${raw('🇺🇸')} ${t('home.hero_eyebrow')}</p>${logo('hero-logo')}<p class="hero-tag">${t('home.hero_tagline')}</p></div>
      <div class="hero-bar glass-dark"><div class="hero-bar-id"><picture><source type="image/webp" srcset="/assets/brand/icon-96.webp 1x, /assets/brand/icon-192.webp 2x"><img class="brand-square" src="/assets/brand/icon-192.png" alt="" width="48" height="48" decoding="async"></picture><strong>UniSoftGo</strong></div>
        <div class="hero-bar-actions"><a class="btn btn-cyan" href="/giftcodes" data-link>${t('nav.giftcodes')}</a><a class="btn btn-primary" href="/games" data-link>${t('home.explore')}</a></div></div>
    </div>`,
    ...featured.map((g) => html`<div class="hero-slide"><img class="hero-img" src="${safeUrl(g.banner_url)}" alt="" decoding="async">
      <div class="hero-bar glass-dark"><div class="hero-bar-id">${safeUrl(g.logo_url) ? html`<img src="${safeUrl(g.logo_url)}" alt="" width="48" height="48">` : ic('gamepad')}<strong>${g.title}</strong></div>
        <div class="hero-bar-actions"><a class="btn btn-cyan" href="/games/${g.slug}" data-link>${t('home.details')}</a>
        ${safeUrl(g.play_url) ? html`<a class="btn btn-primary" href="${safeUrl(g.play_url)}" target="_blank" rel="noopener noreferrer">${t('home.play_now')}</a>` : ''}</div></div></div>`),
  ];

  main.innerHTML = html`
  <div class="container home">
    ${state.settings.maintenance_notice_en ? html`<div class="notice card">${ic('alert', { size: 20 })}<p>${state.settings.maintenance_notice_en}</p></div>` : ''}
    <section class="hero" aria-label="${t('home.featured_banner')}">
      <div class="hero-track" tabindex="0">${slides}</div>
      ${slides.length > 1 ? html`<div class="hero-dots" role="tablist">${slides.map((_, i) => html`<button type="button" role="tab" aria-label="${t('home.slide', { n: i + 1 })}" data-slide="${i}" class="${i === 0 ? 'on' : ''}"></button>`)}</div>` : ''}
    </section>

    <section class="quick" aria-label="${t('home.quick_actions')}">
      <a class="quick-tile card" href="/giftcodes" data-link><span class="tile-ico amber">${ic('gift')}</span><span>${t('nav.giftcodes')}</span></a>
      <a class="quick-tile card" href="/events" data-link><span class="tile-ico violet">${ic('calendar')}</span><span>${t('nav.events')}</span></a>
      <a class="quick-tile card wide" href="/account/tickets" data-link><span class="tile-ico sky">${ic('lifebuoy')}</span><span>${t('home.support_tickets')}</span></a>
    </section>

    <section class="block">
      ${sectionHead(t('home.featured_games'), { link: '/games' })}
      ${data.games.length > 1 ? html`<div class="chips" role="tablist" aria-label="${t('games.filter_genre')}">
        <button type="button" class="chip on" data-genre="">${t('common.all')}</button>
        ${genres.map((g) => html`<button type="button" class="chip" data-genre="${g}">${g}</button>`)}
      </div>` : ''}
      <div class="${data.games.length === 1 ? 'spot-wrap' : 'game-grid'}" data-games>${data.games.length ? gamesBlock(data.games) : emptyState(t('home.no_games_title'), t('home.no_games_text'), 'gamepad')}</div>
    </section>

    <section class="block">
      ${sectionHead(t('home.quick_codes'))}
      ${data.games.length > 3 ? html`<div class="search-box big">${ic('search', { size: 22 })}<input type="search" data-quick-search placeholder="${t('home.enter_game')}" aria-label="${t('home.enter_game')}"></div>` : ''}
      <div class="mini-grid" data-quick>${data.games.map((g) => html`<div class="mini-card card" data-name="${g.title.toLowerCase()}">
          <div class="mini-art">${cover(g)}</div><h3>${g.title}</h3>
          <a class="btn btn-soft btn-sm" href="/giftcodes?game=${g.slug}" data-link>${t('home.get_codes')}</a></div>`)}
      </div>
      ${data.giftcodes.length ? html`<div class="code-grid">${data.giftcodes.slice(0, 3).map((c) => codeCard(c))}</div>` : ''}
    </section>

    <section class="block">
      ${sectionHead(t('home.news_events'), { link: '/news' })}
      ${data.news.length ? html`<div class="news-grid">${data.news.map((n, i) => newsCard(n, { big: i === 0 }))}</div>` : emptyState(t('home.no_news_title'), t('home.no_news_text'), 'news')}
      ${data.events.length ? html`<h3 class="sub-title">${t('home.current_events')}</h3><div class="event-grid">${data.events.map(eventCard)}</div>` : ''}
    </section>

    <section class="block help-band card glass">
      <div><h2>${t('home.need_help')}</h2><p class="muted">${t('home.need_help_text')}</p></div>
      <div class="help-actions"><a class="btn btn-primary" href="/help" data-link>${ic('lifebuoy', { size: 18 })} ${t('nav.help')}</a>
      <a class="btn btn-ghost" href="/account/tickets/new" data-link>${ic('ticket', { size: 18 })} ${t('tickets.new')}</a></div>
    </section>
  </div>`;

  // Genre chips filter the featured grid client-side.
  main.querySelector('.chips')?.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-genre]');
    if (!chip) return;
    main.querySelectorAll('.chips .chip').forEach((c) => c.classList.toggle('on', c === chip));
    const g = chip.dataset.genre.toLowerCase();
    const list = g ? data.games.filter((x) => genresOf(x).some((y) => y.toLowerCase() === g)) : data.games;
    main.querySelector('[data-games]').innerHTML = list.length ? html`${list.map(gameCard)}` : emptyState(t('games.none'), '');
  });
  main.querySelector('[data-quick-search]')?.addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    main.querySelectorAll('[data-quick] .mini-card').forEach((c) => { c.hidden = q && !c.dataset.name.includes(q); });
  });
  wireCopy(main);
  wireCarousel(main);
}

function wireCarousel(main) {
  const track = main.querySelector('.hero-track');
  const dots = [...main.querySelectorAll('[data-slide]')];
  if (!track || dots.length < 2) return;
  const go = (i) => track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' });
  dots.forEach((d) => d.addEventListener('click', () => go(Number(d.dataset.slide))));
  track.addEventListener('scroll', () => {
    const i = Math.round(track.scrollLeft / track.clientWidth);
    dots.forEach((d, j) => d.classList.toggle('on', j === i));
  }, { passive: true });
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const timer = setInterval(() => {
      if (!track.isConnected) return clearInterval(timer);
      if (track.matches(':hover, :focus-within')) return;
      const i = Math.round(track.scrollLeft / track.clientWidth);
      go((i + 1) % dots.length);
    }, 6000);
  }
}

// ───────────── Games ─────────────
export async function games({ main, query }) {
  setTitle(t('nav.games'));
  const q = query.get('q') || '';
  const genre = query.get('genre') || '';
  const platform = query.get('platform') || '';
  const release = query.get('release') || '';
  const page = Number(query.get('page') || 1);
  const qs = new URLSearchParams({ ...(q && { q }), ...(genre && { genre }), ...(platform && { platform }), ...(release && { release }), page, per: 12 });
  main.innerHTML = html`<div class="container page">${sectionHead(t('nav.games'), { level: 1 })}${skeleton(3)}</div>`;
  const data = await api(`games?${qs}`);
  const opt = (v, l, cur) => html`<option value="${v}" ${raw(v === cur ? 'selected' : '')}>${l}</option>`;
  main.innerHTML = html`<div class="container page">
    ${sectionHead(t('nav.games'), { level: 1 })}
    <p class="lead muted">${t('games.lead')}</p>
    <form class="filters card" data-filters role="search">
      <div class="search-box">${ic('search', { size: 20 })}<input type="search" name="q" value="${q}" placeholder="${t('games.search')}" aria-label="${t('games.search')}"></div>
      <select name="platform" aria-label="${t('games.filter_platform')}">${opt('', t('games.all_platforms'), platform)}${['ios', 'android', 'pc', 'web'].map((p) => opt(p, t(`platform.${p}`), platform))}</select>
      <select name="release" aria-label="${t('games.filter_release')}">${opt('', t('games.all_status'), release)}${['released', 'beta', 'coming_soon', 'in_development'].map((r) => opt(r, releaseLabel(r), release))}</select>
      <button class="btn btn-primary" type="submit">${t('common.apply')}</button>
    </form>
    <div class="chips">${['', ...data.genres].map((g) => html`<a class="chip ${g === genre ? 'on' : ''}" data-link href="/games?${new URLSearchParams({ ...(q && { q }), ...(g && { genre: g }), ...(platform && { platform }), ...(release && { release }) })}">${g || t('common.all')}</a>`)}</div>
    <div class="game-grid">${data.items.length ? data.items.map(gameCard) : emptyState(t('games.none'), t('games.none_text'), 'gamepad')}</div>
    ${pager(page, data.per, data.total, location.pathname + location.search)}
  </div>`;
  main.querySelector('[data-filters]').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const p = new URLSearchParams();
    for (const [k, v] of f) if (v) p.set(k, v);
    if (genre) p.set('genre', genre);
    import('../app.js').then((m) => m.navigate(`/games${p.toString() ? '?' + p : ''}`));
  });
}

export async function gameDetail({ main, params }) {
  const data = await api(`games/${params[0]}`);
  const g = data.game;
  setTitle(g.title);
  const desc = g.description_en;
  const links = g.download_links || {};
  const banner = safeUrl(g.banner_url);
  main.innerHTML = html`<div class="container page game-page">
    <a class="back" href="/games" data-link>${ic('arrowLeft', { size: 18 })} ${t('nav.games')}</a>
    <section class="game-hero card">
      ${banner ? html`<img class="game-hero-img" src="${banner}" alt="">` : html`<div class="game-hero-img art-fallback">${ic('gamepad', { size: 60 })}</div>`}
      <div class="game-hero-bar glass-dark">
        <div class="hero-bar-id">${safeUrl(g.logo_url) ? html`<img src="${safeUrl(g.logo_url)}" alt="" width="56" height="56">` : ''}
          <div><h1>${g.title}</h1><p class="small">${genresOf(g).join(' • ')}</p></div></div>
        <div class="hero-bar-actions">${safeUrl(g.play_url) ? html`<a class="btn btn-primary" href="${safeUrl(g.play_url)}" target="_blank" rel="noopener noreferrer">${ic('play', { size: 18 })} ${t('home.play_now')}</a>` : ''}</div>
      </div>
    </section>
    <div class="detail-grid">
      <article class="card prose">
        <h2>${t('games.about')}</h2>${desc ? textBlock(desc) : html`<p class="muted">${t('games.no_description')}</p>`}
        ${g.screenshots?.length ? html`<h2>${t('games.screenshots')}</h2><div class="shots">${g.screenshots.map((s) => safeUrl(s) ? html`<a href="${safeUrl(s)}" target="_blank" rel="noopener"><img src="${safeUrl(s)}" alt="${t('games.screenshot_of', { title: g.title })}" loading="lazy"></a>` : '')}</div>` : ''}
      </article>
      <aside class="card side-info">
        <dl>
          <div><dt>${t('games.status')}</dt><dd><span class="badge badge-ok">${releaseLabel(g.release_status)}</span></dd></div>
          ${g.platforms ? html`<div><dt>${t('games.platforms')}</dt><dd class="plats">${g.platforms.split(',').map((p) => p.trim()).filter(Boolean).map((p) => html`<span class="badge badge-muted">${ic(PLATFORM_ICON[p] || 'gamepad', { size: 14 })} ${t(`platform.${p}`)}</span>`)}</dd></div>` : ''}
          ${g.version ? html`<div><dt>${t('games.version')}</dt><dd>${g.version}</dd></div>` : ''}
        </dl>
        ${Object.keys(links).length ? html`<h3>${t('games.downloads')}</h3><div class="dl-list">${Object.entries(links).map(([k, v]) => safeUrl(v) ? html`<a class="btn btn-ghost" href="${safeUrl(v)}" target="_blank" rel="noopener noreferrer">${ic('download', { size: 18 })} ${t(`platform.${k}`)}</a>` : '')}</div>` : ''}
        ${safeUrl(g.trailer_url) ? html`<a class="btn btn-ghost" href="${safeUrl(g.trailer_url)}" target="_blank" rel="noopener noreferrer">${ic('play', { size: 18 })} ${t('games.trailer')}</a>` : ''}
        <a class="btn btn-soft" href="/giftcodes?game=${g.slug}" data-link>${ic('gift', { size: 18 })} ${t('home.get_codes')}</a>
      </aside>
    </div>
    ${data.giftcodes.length ? html`<section class="block">${sectionHead(t('nav.giftcodes'), { link: `/giftcodes?game=${g.slug}` })}<div class="code-grid">${data.giftcodes.map((c) => codeCard(c, { showGame: false }))}</div></section>` : ''}
    ${data.news.length ? html`<section class="block">${sectionHead(t('nav.news'))}<div class="news-grid">${data.news.map((n) => newsCard(n))}</div></section>` : ''}
    ${data.events.length ? html`<section class="block">${sectionHead(t('nav.events'))}<div class="event-grid">${data.events.map(eventCard)}</div></section>` : ''}
    ${data.help.length ? html`<section class="block">${sectionHead(t('nav.help'))}<ul class="link-list card">${data.help.map((h) => html`<li><a href="/help/${h.slug}" data-link>${pick(h, 'title')} ${ic('chevronRight', { size: 16 })}</a></li>`)}</ul></section>` : ''}
  </div>`;
  wireCopy(main);
}

// ───────────── News & events ─────────────
export async function news({ main, query }) {
  setTitle(t('nav.news'));
  const cat = query.get('category') || '';
  const q = (query.get('q') || '').slice(0, 80);
  const page = Math.max(1, Number(query.get('page')) || 1);
  const data = await api(`news?${new URLSearchParams({ ...(cat && { category: cat }), ...(q && { q }), page })}`);
  const chipHref = (c) => `/news?${new URLSearchParams({ ...(c && { category: c }), ...(q && { q }) })}`;
  main.innerHTML = html`<div class="container page">
    ${sectionHead(t('nav.news'), { level: 1 })}
    <form class="help-search" role="search" data-news-search><div class="search-box">${ic('search', { size: 20 })}<input type="search" name="q" value="${q}" placeholder="${t('news.search')}" aria-label="${t('news.search')}" maxlength="80"></div></form>
    <div class="chips">${['', 'announcement', 'update', 'patch_notes', 'maintenance', 'developer'].map((c) => html`<a class="chip ${c === cat ? 'on' : ''}" href="${chipHref(c)}" data-link>${c ? t(`news_cat.${c}`) : t('common.all')}</a>`)}</div>
    ${data.items.length ? html`<div class="news-grid">${data.items.map((n, i) => newsCard(n, { big: i === 0 && page === 1 }))}</div>` : emptyState(t('home.no_news_title'), t('home.no_news_text'), 'news')}
    ${pager(page, data.per, data.total, location.pathname + location.search)}
  </div>`;
  main.querySelector('[data-news-search]').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = e.target.q.value.trim();
    import('../app.js').then((m) => m.navigate(`/news?${new URLSearchParams({ ...(cat && { category: cat }), ...(v && { q: v }) })}`));
  });
}

export async function newsDetail({ main, params }) {
  const { item: n } = await api(`news/${params[0]}`);
  setTitle(pick(n, 'title'));
  const img = safeUrl(n.image_url);
  main.innerHTML = html`<div class="container page narrow">
    <a class="back" href="/news" data-link>${ic('arrowLeft', { size: 18 })} ${t('nav.news')}</a>
    <article class="card prose article">
      ${img ? html`<img class="article-img" src="${img}" alt="">` : ''}
      <div class="news-meta"><span class="badge">${t(`news_cat.${n.category}`)}</span><span class="muted">${formatDate(n.publish_at || n.created_at)}</span>
        ${n.game_slug ? html`<a href="/games/${n.game_slug}" data-link>${n.game_title}</a>` : ''}</div>
      <h1>${pick(n, 'title')}</h1>
      ${pick(n, 'summary') ? html`<p class="lead">${pick(n, 'summary')}</p>` : ''}
      ${textBlock(pick(n, 'body'))}
          </article></div>`;
}

export async function events({ main, query }) {
  setTitle(t('nav.events'));
  const when = ['current', 'upcoming', 'past'].includes(query.get('when')) ? query.get('when') : 'current';
  const TYPES = ['publisher', 'game', 'seasonal', 'community', 'maintenance'];
  const type = TYPES.includes(query.get('type')) ? query.get('type') : '';
  const data = await api(`events?${new URLSearchParams({ when, ...(type && { type }) })}`);
  const href = (w, ty) => `/events?${new URLSearchParams({ when: w, ...(ty && { type: ty }) })}`;
  main.innerHTML = html`<div class="container page">
    ${sectionHead(t('nav.events'), { level: 1 })}
    <p class="lead muted">${t('events.lead')}</p>
    <div class="chips">${['current', 'upcoming', 'past'].map((w) => html`<a class="chip ${w === when ? 'on' : ''}" href="${href(w, type)}" data-link>${t(`events.${w}`)}</a>`)}</div>
    <div class="chips chips-sub">${['', ...TYPES].map((ty) => html`<a class="chip chip-sm ${ty === type ? 'on' : ''}" href="${href(when, ty)}" data-link>${ty ? t(`event_type.${ty}`) : t('events.all_types')}</a>`)}</div>
    ${data.items.length ? html`<div class="event-grid">${data.items.map(eventCard)}</div>` : emptyState(t('events.none'), t('events.none_text'), 'calendar')}
  </div>`;
}

export async function eventDetail({ main, params }) {
  const { item: e } = await api(`events/${params[0]}`);
  setTitle(pick(e, 'title'));
  const img = safeUrl(e.banner_url);
  const sec = (key, field) => pick(e, field) ? html`<h2>${t(key)}</h2>${textBlock(pick(e, field))}` : '';
  main.innerHTML = html`<div class="container page narrow">
    <a class="back" href="/events" data-link>${ic('arrowLeft', { size: 18 })} ${t('nav.events')}</a>
    <article class="card prose article">
      ${img ? html`<img class="article-img" src="${img}" alt="">` : ''}
      <div class="news-meta">${e.event_type ? html`<span class="badge badge-muted">${t(`event_type.${e.event_type}`)}</span>` : ''}<span class="badge">${ic('clock', { size: 14 })} ${eventRange(e)}</span>${e.game_slug ? html`<a href="/games/${e.game_slug}" data-link>${e.game_title}</a>` : ''}</div>
      <h1>${pick(e, 'title')}</h1>
      ${textBlock(pick(e, 'description'))}
      ${sec('events.how_to', 'how_to')}${sec('events.rules', 'rules')}${sec('events.rewards', 'rewards')}
      <p class="notice-inline small">${ic('info', { size: 16 })} ${t('events.disclaimer')}</p>
    </article></div>`;
}

// ───────────── Gift codes ─────────────
export async function giftcodes({ main, query }) {
  setTitle(t('nav.giftcodes'));
  const game = query.get('game') || '';
  const page = Number(query.get('page') || 1);
  const [data, gamesList] = await Promise.all([
    api(`giftcodes?${new URLSearchParams({ ...(game && { game }), page })}`),
    api('games?per=24'),
  ]);
  main.innerHTML = html`<div class="container page">
    ${sectionHead(t('nav.giftcodes'), { level: 1 })}
    <p class="lead muted">${t('giftcodes.lead')}</p>
    <div class="notice card">${ic('info', { size: 20 })}<p>${t('giftcodes.disclaimer')}</p></div>
    <div class="chips">${[{ slug: '', title: t('common.all') }, ...gamesList.items].map((g) => html`<a class="chip ${g.slug === game ? 'on' : ''}" href="/giftcodes${g.slug ? `?game=${g.slug}` : ''}" data-link>${g.title}</a>`)}</div>
    ${data.items.length ? html`<div class="code-grid">${data.items.map((c) => codeCard(c))}</div>` : emptyState(t('giftcodes.none'), t('giftcodes.none_text'), 'gift')}
    ${pager(page, data.per, data.total, location.pathname + location.search)}
  </div>`;
  wireCopy(main);
}

// ───────────── Help & FAQ ─────────────
export async function help({ main, query }) {
  setTitle(t('nav.help'));
  const q = query.get('q') || '';
  const cat = query.get('category') || '';
  const data = await api(`help?${new URLSearchParams({ ...(q && { q }), ...(cat && { category: cat }) })}`);
  const catIcon = { faq: 'help', account: 'user', technical: 'settings', purchases: 'gift', bugs: 'alert', maintenance: 'clock', 'game-help': 'gamepad', 'known-issues': 'info' };
  main.innerHTML = html`<div class="container page">
    ${sectionHead(t('nav.help'), { level: 1 })}
    <form class="help-search" role="search" data-help-search><div class="search-box big">${ic('search', { size: 22 })}<input type="search" name="q" value="${q}" placeholder="${t('help.search')}" aria-label="${t('help.search')}"></div></form>
    <div class="cat-grid">${data.categories.map((c) => html`<a class="cat-tile card ${c.slug === cat ? 'on' : ''}" href="/help?category=${c.slug}" data-link>
      <span class="tile-ico sky">${ic(catIcon[c.slug] || 'book')}</span><span><strong>${c.name_en}</strong><span class="muted small">${t('help.articles_n', { n: c.count })}</span></span></a>`)}</div>
    <section class="block">
      ${sectionHead(q ? t('help.results_for', { q }) : cat ? t('help.in_category') : t('help.all_articles'))}
      ${data.items.length ? html`<ul class="link-list card">${data.items.map((a) => html`<li><a href="/help/${a.slug}" data-link><span>${pick(a, 'title')}${a.game_title ? html` <span class="badge badge-muted">${a.game_title}</span>` : ''}</span>${ic('chevronRight', { size: 16 })}</a></li>`)}</ul>`
        : emptyState(t('help.none'), t('help.none_text'), 'help')}
    </section>
    <section class="help-band card glass"><div><h2>${t('help.still_need')}</h2><p class="muted">${t('help.still_need_text')}</p></div>
      <div class="help-actions"><a class="btn btn-primary" href="/account/tickets/new" data-link>${ic('ticket', { size: 18 })} ${t('tickets.new')}</a><a class="btn btn-ghost" href="/faq" data-link>${t('nav.faq')}</a></div></section>
  </div>`;
  main.querySelector('[data-help-search]').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = e.target.q.value.trim();
    import('../app.js').then((m) => m.navigate(v ? `/help?q=${encodeURIComponent(v)}` : '/help'));
  });
}

export async function helpArticle({ main, params }) {
  const { item: a } = await api(`help/${params[0]}`);
  setTitle(pick(a, 'title'));
  main.innerHTML = html`<div class="container page narrow">
    <a class="back" href="/help${a.category ? `?category=${a.category}` : ''}" data-link>${ic('arrowLeft', { size: 18 })} ${t('nav.help')}</a>
    <article class="card prose article"><h1>${pick(a, 'title')}</h1>${textBlock(pick(a, 'body'))}</article>
    <section class="help-band card glass"><div><h2>${t('help.still_need')}</h2></div><div class="help-actions"><a class="btn btn-primary" href="/account/tickets/new" data-link>${t('tickets.new')}</a></div></section>
  </div>`;
}

export async function faq({ main }) {
  setTitle(t('nav.faq'));
  const data = await api('help?faq=1');
  main.innerHTML = html`<div class="container page narrow">
    ${sectionHead(t('nav.faq'), { level: 1 })}
    ${data.items.length ? html`<div class="faq">${data.items.map((a) => html`<details class="card faq-item"><summary>${pick(a, 'title')}${ic('chevronDown', { size: 18 })}</summary><div class="prose">${textBlock(pick(a, 'body'))}</div></details>`)}</div>`
      : emptyState(t('help.none'), '', 'help')}
  </div>`;
}

// ───────────── Support hub ─────────────
export async function support({ main }) {
  setTitle(t('nav.support'));
  const s = state.settings;
  const card = (icon, tone, title, text, action) => html`<div class="card support-card"><span class="tile-ico ${tone}">${ic(icon)}</span><h2 class="h3">${title}</h2><p class="muted">${text}</p>${action}</div>`;
  main.innerHTML = html`<div class="container page">
    ${sectionHead(t('nav.support'), { level: 1 })}
    <p class="lead muted">${t('support.lead')}</p>
    <div class="support-grid">
      ${card('lifebuoy', 'sky', t('support.help_title'), t('support.help_text'), html`<a class="btn btn-ghost" href="/help" data-link>${t('nav.help')}</a>`)}
      ${card('ticket', 'violet', t('support.ticket_title'), t('support.ticket_text'), html`<a class="btn btn-primary" href="/account/tickets/new" data-link>${ic('plus', { size: 18 })} ${t('tickets.new')}</a>`)}
      ${card('list', 'sky', t('support.my_title'), t('support.my_text'), html`<a class="btn btn-ghost" href="/account/tickets" data-link>${t('nav.tickets')}</a>`)}
      ${card('key', 'amber', t('support.recover_title'), t('support.recover_text'), html`<a class="btn btn-ghost" href="/forgot-password" data-link>${t('auth.forgot')}</a>`)}
    </div>
    <section class="block card support-note">
      <h2 class="h3">${ic('shield', { size: 20 })} ${t('support.safety_title')}</h2>
      <p>${t('support.safety_text')}</p>
      ${s.fanpage_url ? html`<a class="btn btn-ghost btn-sm" href="${s.fanpage_url}" target="_blank" rel="noopener noreferrer">${ic('facebook', { size: 16 })} ${t('contact.open_fanpage')}</a>` : ''}
    </section>
  </div>`;
}

// ───────────── Static pages (About, Contact, legal drafts) ─────────────
export async function staticPage({ main, params }) {
  const key = params[0];
  const doc = LEGAL[key];
  setTitle(doc.title);
  const s = state.settings;
  const contact = key === 'contact' ? html`<div class="contact-grid">
      <div class="card contact-card"><span class="tile-ico sky">${ic('ticket')}</span><h3>${t('contact.tickets')}</h3><p class="muted">${t('contact.tickets_text')}</p><a class="btn btn-primary" href="/account/tickets/new" data-link>${t('tickets.new')}</a></div>
      <div class="card contact-card"><span class="tile-ico violet">${ic('facebook')}</span><h3>${t('contact.fanpage')}</h3>
        ${s.fanpage_url ? html`<a class="btn btn-ghost" href="${s.fanpage_url}" target="_blank" rel="noopener noreferrer">${t('contact.open_fanpage')} ${ic('external', { size: 16 })}</a>` : html`<p class="muted">${t('contact.pending')}</p>`}</div>
      <div class="card contact-card"><span class="tile-ico amber">${ic('mail')}</span><h3>${t('contact.email')}</h3>
        ${s.contact_email ? html`<a href="mailto:${s.contact_email}">${s.contact_email}</a>` : html`<p class="muted">${t('contact.pending')}</p>`}</div>
    </div>` : '';
  main.innerHTML = html`<div class="container page narrow">
    ${sectionHead(doc.title, { level: 1 })}
    ${doc.draft ? html`<div class="notice card">${ic('info', { size: 20 })}<p>${t('legal.draft_notice')}</p></div>` : ''}
    ${contact}
    <article class="card prose">${doc.intro ? html`<p class="lead">${doc.intro}</p>` : ''}
      ${doc.sections.map(([h, ...ps]) => html`<h2>${h}</h2>${ps.map((p) => html`<p>${p}</p>`)}`)}
      ${doc.updated ? html`<p class="muted small">${t('legal.updated', { date: doc.updated })}</p>` : ''}
    </article></div>`;
}

export { esc, formatDateTime };
