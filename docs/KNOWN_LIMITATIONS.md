# QA report, test results & known limitations (Master Prompt V6)

Results are only listed as PASS when they were actually executed. Date: 2026-12-10, Node 22, `npm test`.

## 1. Automated tests — `npm test`
**56 tests: 56 PASS, 0 FAIL.** (Node `node:test` against the real API router, with Node's built-in SQLite standing in for D1 and every migration applied.)

| Result | Test |
|---|---|
| PASS | registration creates account, 5-char UID, UTC timestamp and session |
| PASS | registration validates inputs |
| PASS | usernames are unique case-insensitively |
| PASS | UID generator: regex, alphabet and rough uniformity |
| PASS | UID collisions are retried and unique constraint holds |
| PASS | UIDs of deleted accounts are never reissued |
| PASS | UID column rejects malformed values at the database level |
| PASS | login: generic errors, success, logout, suspension |
| PASS | login brute-force protection |
| PASS | sessions expire (idle and absolute) |
| PASS | session tokens are stored hashed, never in plaintext |
| PASS | password change requires current password and revokes other sessions |
| PASS | secondary password: reauth required, must differ from primary, stored hashed |
| PASS | display name update and UID/creation date immutability |
| PASS | CSRF: cross-origin and non-JSON writes are rejected |
| PASS | giftcodes: only published / due-scheduled codes are public |
| PASS | giftcodes of unpublished games stay private |
| PASS | giftcode validation and duplicate protection |
| PASS | news scheduling and drafts are enforced server-side |
| PASS | content RBAC: players, support and moderators cannot use the CMS |
| PASS | admin actions are audit-logged without secrets |
| PASS | games directory search/filter/pagination |
| PASS | URL fields only accept https or same-site paths |
| PASS | migrations apply cleanly and create every required table |
| PASS | only an English string table ships |
| PASS | <html lang="en"> and no language selector or language preference logic |
| PASS | no Vietnamese text in the website, admin panel, legal pages or API messages |
| PASS | admin forms and CMS whitelist no longer accept *_vi fields |
| PASS | strings, content fields and dates are English |
| PASS | every translation key used in the frontend exists |
| PASS | every API error code has an English message |
| PASS | recovery request: identical response for existing/unknown users; no submitted values stored |
| PASS | recovery by creation date records match/mismatch |
| PASS | only Admin/Owner can issue codes; Support can only request more info |
| PASS | code for unknown-account requests cannot be issued |
| PASS | full recovery: new password works, sessions revoked, code single-use |
| PASS | recovery code expires after 10 minutes |
| PASS | recovery code is invalidated after 5 wrong attempts and on reissue |
| PASS | staff cannot approve their own recovery request |
| PASS | site mode is decided by hostname, with an explicit override |
| PASS | public domain never serves admin endpoints (even to an Owner) |
| PASS | admin domain only exposes sign-in + admin endpoints, sharing the same database |
| PASS | public-domain registration still works and players cannot reach admin |
| PASS | players see only their own tickets |
| PASS | ticket lifecycle with staff reply and statuses |
| PASS | support staff cannot read tickets assigned to someone else; admin can |
| PASS | staff RBAC: role hierarchy and owner protection |
| PASS | owner bootstrap works once, requires the secret |
| PASS | dashboard shows real counts |
| PASS | account deletion request, admin deletion and UID tombstone |
| PASS | migration 0003 is additive and adds featured news, event types, help sections and social settings |
| PASS | news: featured first, search, and no legacy *_vi fields in public responses |
| PASS | events: type is validated, filterable and shown |
| PASS | social links: Owner only, https on the platform domain only |
| PASS | footer: official copy is exact and the footer links to legal, contact, help and support |
| PASS | tickets support the optional in-game UID and the five V6 statuses |

## 2. V6 requirement checklist
| Area (V6 §) | Status | Evidence / note |
|---|---|---|
| Registration, username uniqueness (§13) | PASS | automated tests |
| UID `^[A-Z0-9]{5}$`, CSPRNG, collision retry, never reused (§14) | PASS | automated tests |
| Login/logout, sessions, expiry, brute-force limit, revocation (§15) | PASS | automated tests |
| Account overview/settings, immutable UID & creation date (§16) | PASS | automated tests + browser check |
| Secondary security password (§17) | PASS | automated tests |
| Manual Fanpage recovery, 10-min single-use codes, RBAC (§18) | PASS | automated tests |
| Gift code draft/scheduled/hidden/archived never public (§12) | PASS | automated tests |
| Ticket privacy, statuses, optional in-game UID (§20) | PASS | automated tests |
| Admin RBAC, Owner bootstrap, audit logs (§21, §24) | PASS | automated tests |
| Content management: games, news (featured/search), events (types), help (§10, §11, §19) | PASS | automated tests |
| Database migrations, additive only (§22) | PASS | automated tests + `wrangler d1 migrations apply --local` (0001–0003 applied) |
| English-only interface (§4) | PASS | automated source scan + browser scan (see §3) |
| Footer exact copy, links, copyright (§25) | PASS | automated test + screenshots (light and dark, mobile and desktop) |
| Responsive UI (§7) | PASS (emulated) | See §3. Chromium emulation only. |
| Admin panel on admin.unisoftgo.com (Owner request) | PASS | automated tests + two-host local run |
| Cloudflare Turnstile (§23, "where appropriate") | NOT TESTED | Not added: it needs a site key/secret from the Owner's Cloudflare account. D1 rate limiting is active on register/login/recovery. |
| Production deploy / DNS / www redirect (§3) | NOT TESTED | Not performed — needs Owner approval. Steps are in DEPLOYMENT.md. |
| Physical iOS/Android/iPad devices | NOT TESTED | Only Chromium device emulation. |
| Legal pages (§26) | PARTIAL | Drafts written for Owner review; not reviewed by a lawyer. No address, phone, registration number or social accounts invented. |

## 3. Browser checks (local `wrangler pages dev` + local D1, Chromium via Playwright)
- **Responsive / English-only scan: PASS — 385 page loads, 0 problems.** Viewports 360×800, 390×844, 430×932, 768×1024, 1024×768, 1440×900, 1920×1080; 19 public pages in light and dark mode at each size, plus 5 account pages and 12 admin pages while signed in as an Admin. Each page was checked for horizontal overflow, `<html lang="en">`, no language selector, no Vietnamese text, and no page errors.
- The first run found horizontal overflow on the admin panel and Account Settings at 360–768 px (a grid column stretched by long content). It was fixed by using `minmax(0, 1fr)` grid tracks, and the second run was clean.
- Footer screenshots checked in light and dark mode on mobile and desktop.
- Admin host split: registered on the public host → `/admin/...` redirected to admin.unisoftgo.com → staff sign-in → Owner bootstrap → gift code published → visible on the public site.

## 4. Known limitations
- Not deployed by me; production domains, DNS, the www redirect and Cloudflare Access are not set up (they need Owner approval and access).
- Turnstile is not enabled (it needs the Owner's site key). D1 fixed-window rate limiting protects register, login, recovery and tickets.
- No image upload (R2 is out of scope): admins paste https image URLs or commit images under `public/assets/`.
- Article bodies are plain text (paragraphs and line breaks), not rich text.
- Help and news search use SQL `LIKE` (fine at this scale).
- Account deletion is a request that an Admin processes.
- Google Fonts loads from fonts.googleapis.com; self-host it for zero third-party requests.
- Legacy `*_vi` database columns remain (unused) because dropping columns is a destructive migration.
- Not tested on physical iOS/Android/iPad devices or Windows browsers — Chromium emulation only.
- Legal pages are drafts for Owner review, not lawyer-reviewed.
