# QA report, test results & known limitations

Results are only listed as PASS when they were actually executed. Date: 2026-12-22, Node 22.

Scope of this round (Owner request):
1. Remove the account feature only — the website is a plain publisher information site with no sign-up or sign-in. Everything else (games, news, events, gift codes, help, FAQ, support/contact pages, legal pages, footer, admin panel) keeps working.
2. Easier data entry in the admin panel, with **Vietnamese as the panel's default language**.
3. A **Vietnamese / English switch** on the website (unisoftgo.com). English stays the default.

## 1. Automated tests — `npm test`
**45 tests: 45 PASS, 0 FAIL.** (Node `node:test` against the real API router, with Node's built-in SQLite standing in for D1 and every migration 0001–0004 applied.)

| Result | Test |
|---|---|
| PASS | giftcodes: only published / due-scheduled codes are public |
| PASS | giftcodes of unpublished games stay private |
| PASS | giftcode validation and duplicate protection |
| PASS | news scheduling and drafts are enforced server-side |
| PASS | content RBAC: visitors, support and moderators cannot use the CMS |
| PASS | admin actions are audit-logged without secrets |
| PASS | games directory search/filter/pagination |
| PASS | URL fields only accept https or same-site paths |
| PASS | migrations apply cleanly and create every required table |
| PASS | exactly two string tables ship (vi, en) with the same keys and no empty values |
| PASS | placeholders match between languages |
| PASS | locale resolution, content fallback and date formats |
| PASS | website defaults to English, admin panel to Vietnamese, both with a VI/EN switch |
| PASS | every translation key used in the frontend exists in both languages |
| PASS | every API error code has a message in both languages |
| PASS | legal pages exist in both languages and never mention accounts, sign-up or tickets |
| PASS | the public website has no account, sign-up, ticket or recovery pages or links |
| PASS | site mode is decided by hostname, with an explicit override |
| PASS | public domain never serves admin endpoints (even to an Owner) |
| PASS | admin domain only exposes sign-in + admin endpoints, sharing the same database |
| PASS | public domain has no sign-in at all; it is a plain information website |
| PASS | staff RBAC: role hierarchy and owner protection |
| PASS | Owner creates staff accounts; Admin only lower roles; lower roles cannot |
| PASS | Owner/Admin can reset a lower staff password; the user is signed out |
| PASS | first Owner setup: needs the secret, creates the account once, signs it in |
| PASS | dashboard shows real content counts |
| PASS | staff sign-in: cookie flags, hashed password, no hash in responses |
| PASS | the website has no public sign-up, account, ticket or recovery endpoints |
| PASS | accounts without a staff role cannot sign in (same answer as a wrong password) |
| PASS | UID generator: regex, alphabet and rough uniformity |
| PASS | UID collisions are retried and unique constraint holds |
| PASS | UIDs of deleted accounts are never reissued |
| PASS | UID column rejects malformed values at the database level |
| PASS | login: generic errors, success, logout, suspension |
| PASS | login brute-force protection |
| PASS | sessions expire (idle and absolute) |
| PASS | session tokens are stored hashed, never in plaintext |
| PASS | staff password change requires current password and revokes other sessions |
| PASS | re-auth: wrong password rejected, right password accepted |
| PASS | CSRF: cross-origin and non-JSON writes are rejected |
| PASS | migration 0003 is additive and adds featured news, event types, help sections and social settings |
| PASS | news: featured first, bilingual search, and a title in at least one language |
| PASS | events: type is validated, filterable and shown |
| PASS | social links: Owner only, https on the platform domain only |
| PASS | footer: official copy is exact and the footer links to legal, contact, help and support |

## 2. Requirement checklist
| Area | Status | Evidence / note |
|---|---|---|
| No player accounts: no sign-up, sign-in, account pages, tickets or recovery on the website | PASS | API returns 404 for all of them (tests); `/account`, `/register`, `/login`, `/forgot-password`, `/account/tickets` show the 404 page; no such links anywhere (browser check + source scan) |
| Other website features unchanged | PASS | Content, gift code, news/event, help, site-mode and footer tests; browser scan of 15 public pages |
| Support & Contact without tickets | PASS | Support page: Help Center, FAQ, Contact (Fanpage/email), safety note. Help articles that pointed to tickets now point to the Fanpage/email (migration 0004) |
| VI / EN switch on the website, English default, choice remembered | PASS | Browser check: header + drawer switch, `<html lang>` follows, reload keeps the choice |
| Bilingual content with fallback | PASS | Tests: VI-only post accepted (slug from the Vietnamese title) and shown on the English site; search finds Vietnamese text |
| Admin panel Vietnamese by default, switchable to English | PASS | Browser check |
| Easier admin forms | PASS | Browser check: VI/EN tabs with "filled" dots, slug auto-filled from the title, image previews, platform checkboxes, grouped sections, sticky "Lưu & đăng ngay" / "Lưu thay đổi" bar, quick-create tiles on the dashboard |
| Staff accounts without public sign-up | PASS | Tests: first Owner created once via the setup token; Owner/Admin create lower staff; password reset; non-staff cannot sign in |
| Migrations additive only | PASS | Tests + `wrangler d1 migrations apply --local` (0001–0004 applied). No table/column dropped, no row deleted |
| Footer exact English copy | PASS | Automated test |
| Production deploy / DNS | NOT TESTED | Not performed — needs Owner approval |
| Physical iOS/Android/iPad devices | NOT TESTED | Chromium emulation only |
| Legal pages | PARTIAL | Rewritten in EN + VI for a site without accounts; drafts for Owner review, not lawyer-reviewed |

## 3. Browser checks (local `wrangler pages dev` + local D1, Chromium via Playwright)
- **End-to-end script: 39 checks PASS.** English default → switch to Vietnamese → reload keeps Vietnamese → Support/Contact/Help/Gift codes in Vietnamese with no ticket/account wording → old account URLs are 404 → admin redirects to the staff sign-in (Vietnamese) → first-time setup creates the Owner → menu has no users/tickets/recovery → new news post entered in Vietnamese only, slug auto-filled, image preview, "Lưu & đăng ngay" publishes → missing title shows an error → Owner creates a staff account → panel switches to English → admin form fits a 390 px phone → the Vietnamese-only post appears on the English website. No page errors.
- **Responsive scan: PASS — 448 page loads, 0 problems.** Viewports 360×800, 390×844, 430×932, 844×390, 768×1024, 1024×768, 1440×900, 1920×1080; 15 public pages and 13 admin pages; English in light mode and Vietnamese in dark mode at each size. Each page was checked for horizontal overflow, the expected `<html lang>`, untranslated string keys and page errors.
- Found and fixed during QA: the "Nổi bật" checkbox was styled like a text box; the bottom-nav label "Trung tâm hỗ trợ" was cut off on phones (now "Hỗ trợ"); in local all-in-one mode the admin pages showed the public menu; the admin header overflowed at 360–430 px after the VI/EN switch was added; the 🇺🇸 flag emoji showed as the letters "US" on Windows PCs and is now an SVG flag (hero badge, footer, About page).

## 4. Known limitations
- Not deployed by me; production domains, DNS and Cloudflare Access are not set up (they need Owner approval and access).
- Players contact support through the Fanpage or email shown on the Contact page; there is no contact form on the website.
- Old tables for accounts, tickets and recovery stay in the database (unused) because dropping them is a destructive migration.
- Content translations are entered by staff; nothing is machine-translated. If one language is empty, the other one is shown.
- No image upload (R2 is out of scope): admins paste https image URLs or commit images under `public/assets/`.
- Article bodies are plain text (paragraphs and line breaks), not rich text.
- Google Fonts loads from fonts.googleapis.com; self-host it for zero third-party requests.
- Not tested on physical iOS/Android/iPad devices or Windows browsers — Chromium emulation only.
- Legal pages are drafts for Owner review, not lawyer-reviewed.
