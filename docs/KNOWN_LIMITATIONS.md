# Status, test results & known limitations

## Test results (run 2026-12-10, `npm test`, Node 22)
**50 tests, 50 passed, 0 failed.** Covered: public/admin domain split (host detection, admin API 404 on unisoftgo.com even for the Owner, only sign-in + admin API on admin.unisoftgo.com, players refused, changes synced through the shared DB), registration & validation, case-insensitive username uniqueness, UID regex/alphabet/uniformity, UID collision retry & rollback, UID never reused after deletion, DB-level UID format checks, login (generic errors, suspension), brute-force limit, session idle/absolute expiry, hashed session tokens, password change + session revocation, secondary password (re-auth, ≠ primary, hashed, can't log in), UID/created date immutability, CSRF origin/content-type, recovery request anti-enumeration, creation-date verification, recovery RBAC (Support can't issue, attestation required), full recovery + session revocation + replay refusal, 10-min expiry, 5-attempt lock & reissue invalidation, self-approval block, gift code visibility (draft/hidden/archived/future never public), codes of hidden games private, gift code validation/duplicates, news scheduling, CMS RBAC, audit logging without secrets, game search/filter/pagination, URL validation, migrations create all tables (no DROP), ticket isolation, ticket lifecycle, support-assignment isolation, role hierarchy & Owner protection, Owner bootstrap once, real dashboard counts, deletion + UID tombstone, English default (even with a Vietnamese browser), VI switching & persistence, invalid stored locale → EN, content EN fallback, en/vi key parity, every UI key and API error code translated.

Also verified manually in a local `wrangler pages dev` + local D1 run with Chromium: migrations apply, register → UID shown, Owner bootstrap, publish gift code in admin → visible publicly; 20 routes × 7 viewports (360×800 … 1920×1080) with no horizontal overflow and no console errors; EN/VI and light/dark.

## Browser checks (local `wrangler pages dev`, two instances on one local D1: SITE_MODE=public and SITE_MODE=admin)
Register on the public site → `/admin/...` on the public host redirects to `https://admin.unisoftgo.com/...` → admin host shows the staff sign-in (no player nav, footer or register link) → Owner bootstrap → gift code published from the admin host → visible on the public site. No page errors; no horizontal overflow at 360/390/768/1280 px. Not checked on the real Cloudflare domains (not deployed by me).

## Working
Everything in the deliverables list is implemented in code: homepage (concept layout), games directory/detail, news, events, gift codes, help/FAQ, legal drafts, registration, 5-char UID, login/logout/sessions, account overview/settings/security, secondary password, Fanpage-assisted recovery + admin code issuing, support tickets, admin panel (dashboard, CMS, users, tickets, recovery, staff roles, audit logs, settings), D1 migrations, EN/VI.

## Pending Owner input
- **Fanpage URL, support email, company address** — the Owner adds/edits them in Admin › Website settings (hidden until set).
- **Game content/art** — the Owner adds/edits games, news, events, gift codes and help articles in the Admin panel. `seed/dev_sample.sql` is preview-only.
- **Legal pages** (Privacy, Terms, Data deletion) — accepted by the Owner as reasonable general text (2026-12-10); not reviewed by a lawyer.
- **Domain** — production domain is `unisoftgo.com`; Cloudflare project/D1/DNS are not provisioned yet (see DEPLOYMENT.md).

## Limitations
- Rate limiting is a D1 fixed window (no Turnstile yet). Turnstile can be added on register/login/recovery if abuse appears.
- No image upload (R2 is out of scope); admins paste https URLs or commit images under `public/assets/`.
- Article bodies are plain text (paragraphs/line breaks), not rich text/Markdown.
- Help-center search uses SQL `LIKE` (fine at this scale; no full-text index).
- Account deletion is a request processed by an Admin (not instant self-service).
- Google Fonts is loaded from fonts.googleapis.com; self-host it if you want zero third-party requests.
- The game card/banner placeholders use a gradient + icon when no art is uploaded.
- Not tested on physical iOS/Android devices — only Chromium emulation of the listed viewports.
