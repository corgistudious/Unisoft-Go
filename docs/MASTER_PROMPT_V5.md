# UNISOFTGO — COMPLETE MASTER DEVELOPMENT PROMPT V5 (FINAL)

> Saved 2026-12-10 at Owner request. This prompt supersedes all previous UniSoftGo prompts.
> UI layout must follow `docs/DESIGN_CONCEPT.md` (~90% match to concept screenshots).

## YOUR ROLE
Principal Full-Stack Engineer, Senior UI/UX Designer, Cloudflare Solutions Architect, Database Architect, Security Engineer, QA Lead and Technical Product Owner.
Mission: develop the official UniSoftGo website into a complete, polished, secure, bilingual Game Publisher & Player Support Portal. Implement real functionality, not just interfaces or placeholder buttons.

### Official project information
- Brand: UniSoftGo
- Repository: https://github.com/corgistudious/Unisoft-Go
- Domain: https://unisoftgo.com
- Frontend hosting: Cloudflare Pages Free
- Backend: Cloudflare Pages Functions
- Database: Cloudflare D1 Free
- Default language: English; secondary: Vietnamese
- Website account UID: exactly 5 random uppercase alphanumeric characters
- Monthly infrastructure target: $0 within actual free-tier quotas
- Production deployment: requires explicit Owner approval

## 1. FUNDAMENTAL PROJECT SCOPE
Official information and support portal for games developed/published under UniSoftGo. Provides:
1. Publisher Homepage 2. Game Directory 3. Game Detail Pages 4. News & Announcements 5. Event Center 6. Gift Code Center 7. Help Center and FAQ 8. Support Ticket System 9. Website-only User Accounts 10. Account Security Settings 11. Manual Password Recovery 12. Secure Admin Panel 13. EN/VI Language Switching 14. Legal and Contact Pages.

**Critical restriction** — website accounts stay separate from game accounts. Do NOT implement: game account linking; game login through UniSoftGo; character management; in-game inventory; player currencies/balances; game-server gameplay functions; direct game DB manipulation; automatic in-game reward delivery; website payment gateways; website top-ups; Xsolla; game IAP processing. Each game retains its own backend, accounts, currency, rewards and admin controls.

## 2. INITIAL REPOSITORY AUDIT
Clone; inspect all source; identify HTML/CSS/JS structure; review Pages Functions, D1 schema, Wrangler config; identify incomplete features, bugs, unsafe patterns; preserve useful code and history; choose maintainable architecture compatible with Pages Free; create a development branch; implement without needlessly replacing working components.
No force-push, branch deletion, real DB resets or production infra changes without authorization. Do not stop after auditing or planning.

## 3. OFFICIAL BRANDING AND UI DESIGN
Premium gaming publisher interface with unique UniSoftGo identity.
**Logo**: official Owner-provided logo — distinctive blue letter U containing a play-triangle. No emoji/generic/AI replacement. If the asset is missing, mark integration pending.
**Colors**: Deep Navy `#071428`, Dark Blue `#10284C`, Primary Blue `#1687EF`, Electric Blue `#278EFF`, Cyan `#38D9FF`, White `#FFFFFF`, Secondary Text `#AFC4DF`. Light and Dark mode.
**Visual**: modern HD gaming style, premium typography, clean hierarchy, subtle glassmorphism, layered cards, elegant shadows, controlled glow, original banner layouts, consistent spacing, Lucide-style icons, smooth lightweight animations, professional on PC and mobile. Avoid generic AI-template styling.
**Buttons**: raised white/cyan borders, subtle 3D depth, highlights, hover glow, press-down animation, active, keyboard focus, disabled, loading, success/error feedback. Animations must not distort layout.

## 4. RESPONSIVE UI
Desktop, Windows PC, iPhone, Android phones, iPad, Android tablets. Test at 360×800, 390×844, 430×932, 768×1024, 1024×768, 1440×900, 1920×1080.
No overlap, clipped text, cropped buttons, unintended horizontal scroll; safe-area support; good touch targets; keyboard navigation; responsive typography; reduced-motion.
Premium mobile bottom-navigation bar (max 5 primary destinations) + secondary menu.

## 5. COMPLETE BILINGUAL SYSTEM
`en` (DEFAULT), `vi` (optional). New visitors always see English regardless of location/browser language.
EN/VI selector with globe icon in header: highlight selection, switch without full reload, persist in localStorage, validate saved value, fall back to English.
Translate all user-visible content (header, nav, all pages, admin, forms, validation, dialogs, notifications, error pages, legal nav, a11y labels) via centralized `src/locales/en.json` and `src/locales/vi.json` — no scattered hardcoded strings.
Separate EN/VI editorial content for game descriptions, news, events, giftcode descriptions, help articles, FAQ, maintenance notices; missing VI falls back to EN. Do not fabricate translations of official announcements. Update `<html lang>`; locale-aware formatting.

## 6. WEBSITE STRUCTURE
Public: Home, Games, Game Details, News, Events, Gift Codes, Help Center, FAQ, About, Contact, Privacy Policy, Terms of Service, Data Deletion & Privacy Requests.
Account: Register, Login, Forgot Password, Account Overview, Account Settings, Security Settings, My Support Tickets.
Admin: Staff Login, Dashboard, Games, News, Events, Gift Codes, Help Articles, Website Users, Support Tickets, Password Recovery Requests, Staff & Roles, Audit Logs, Website Settings.
Clean route names, consistent navigation.

## 7. HOMEPAGE
Logo & nav; featured game banner; featured game cards; latest announcements; current/upcoming events; recently published giftcodes; Help Center shortcuts; support shortcuts; footer & legal links. Never invent download stats, ratings, dates or release claims.

## 8. GAME DIRECTORY AND GAME DETAILS
Directory: search, genre/platform/release-status filters, featured games, responsive cards, pagination.
Detail: title, logo, banner, description EN/VI, genre, platforms, release status, official screenshots, trailer link, version info, official download links, related news/events/giftcodes, help articles. All Admin-controlled; no fabricated images or URLs.

## 9. NEWS AND EVENTS CENTER
News: bilingual CMS for announcements, updates, patch notes, maintenance, developer notices. States Draft/Scheduled/Published/Archived; server-side publication checks.
Events: publisher-wide and game-specific. Fields: game, title EN/VI, description EN/VI, banner, start, end, rules, participation instructions, Admin-supplied reward info, status. No reward distribution — announcements only.

## 10. GIFT CODE CENTER — STRICT FINAL SPECIFICATION
Giftcodes are created/managed inside the games; UniSoftGo only publishes codes manually submitted by authorized admins.
Workflow: game admin creates code → game backend controls validity/rewards → UniSoftGo admin copies code → opens Admin Panel → selects game → pastes code → adds publication info → Draft or publish → appears publicly → players copy → redeem in game.
Admin: select game, paste code, title EN/VI, description EN/VI, redemption instructions EN/VI, publication date, reported expiration, Draft, Schedule, Publish, Hide, Archive, Edit.
Public `/giftcodes`: game name, game icon, title, code, description, publication date, reported expiration, instructions, Copy Code button, publication status. No login required.
Privacy/security: only published shared codes public; draft/hidden/scheduled private; server-side authorization; audit logging; never expose unpublished codes in public API; never list bulk unique single-use batches; do not claim Copy = redeemed. No game DB connection, no reward granting.

## 11. WEBSITE ACCOUNT REGISTRATION
Website-only account (not valid for games). Required: Display Name, Username, Password, Confirm Password, Terms acceptance. No mandatory email.
Display Name: public, editable, validated & escaped. Username: login id, unique (case-insensitive), server-validated, not changeable without separate authorized workflow. Password: strong salted hashing, minimum length, never plaintext/exposed/logged.
On success: create internal record, generate & reserve public UID, record creation timestamp, set status, create secure session, redirect to Account Overview. Database-safe creation logic.

## 12. PUBLIC UID — FIVE UPPERCASE ALPHANUMERIC CHARACTERS
Unique, random, immutable. Exactly 5 chars from `A–Z0–9`, regex `^[A-Z0-9]{5}$` (examples A7K2P, 9XZ4B — not reserved).
Server-side only; CSPRNG; uniform over 36 chars; DB UNIQUE constraint; retry on collision with bounded retries; never derived from username/date/internal ID; never user-chosen/changeable; never reused even after deletion.
Capacity 36^5 = 60,466,176 — handle collisions and eventual exhaustion.
DB: separate internal ID and public UID; uid reservation/tombstone table to prevent reuse; atomic or constraint-protected allocation; no check-then-insert.
Display (read-only) in Account Overview, Profile, authorized Admin account details, support references. UID is not a secret or recovery credential.

## 13. LOGIN SYSTEM
Username + password. Secure verification; HttpOnly, Secure, SameSite cookies; server-side session validation; expiration; logout; brute-force protection; rate limiting; generic errors; suspension checks; session invalidation after password reset. No tokens in localStorage.

## 14. ACCOUNT OVERVIEW
Show UID, Display Name, Username, Creation Date (server UTC), Status, Secondary Password status, Security Settings, Ticket History. UID and creation date not editable.
Settings: update Display Name; change primary password; set/change secondary password; view active sessions; logout other sessions; request account deletion. Reauthentication for sensitive changes.

## 15. SECONDARY SECURITY PASSWORD
Optional; for extra protection and recovery verification. Configurable after registration; different from primary; salted & hashed; never readable by Admin; never logged; rate-limited verification; reauth to create/change; not a login substitute. Users must never send it to Fanpage staff.

## 16. FORGOT PASSWORD — FANPAGE-ASSISTED RECOVERY
1. User enters username.
2. Chooses: A. Account Creation Date, or B. Secondary Security Password. Creation date is supporting info only, never sufficient alone. Secondary password verified server-side only, never revealed.
3. Create D1 request record: request ID, account ref, verification method, outcome, created, status, expiration, audit info. Don't store sensitive submitted values. Generic responses (anti-enumeration).
4. Display: "Please contact the official UniSoftGo Facebook Page and provide your Recovery Request ID." Real Fanpage URL configured by Owner — do not invent.
5. Admin Password Recovery module: review requests, permitted account info, verification results; request more evidence; approve/reject; issue recovery codes only after trustworthy ownership verification. Never approve solely on creation date, public UID or unsolicited Fanpage message; otherwise deny/defer.
6. Recovery code: CSPRNG, unpredictable, 10-minute expiry, bound to account+request, stored hashed, rate-limited, single-use, invalidated on consumption/replacement/expiry. Shared only with verified owner via approved channel.
7. User enters code; server verifies all restrictions.
8. New Password + Confirm. On success: save hash, consume code, complete request, revoke sessions, audit log, return to Login. Never show old password. Don't auto-erase secondary password.

## 17. HELP CENTER & SUPPORT TICKETS
Help Center: searchable articles, FAQ, game-specific help, troubleshooting, account guides, bug reporting, purchase/IAP support docs, known issues, maintenance guides.
Tickets (authenticated): create, select game, category, subject, description, optional in-game UID, status, staff replies, additional messages, history. Statuses: Open, In Review, Waiting for Player, Resolved, Closed. Server-side authorization on every operation; no cross-account access.

## 18. SECURE ADMIN PANEL
Roles: Owner, Admin, Moderator, Support.
Owner: highest authority — staff roles, games, news, events, giftcodes, help, tickets, users, recovery, audit logs, settings. Provisioned via protected bootstrap; never auto-granted by username/UID; lower roles cannot demote/take over Owner.
Admin: content, users, support workflows. Moderator: assigned moderation & reports. Support: assigned tickets, escalate recovery; no unrestricted password reset.
Modules: Dashboard, Games, News, Events, Gift Codes, Help Articles, Users, Tickets, Recovery Requests, Staff Roles, Audit Logs, Settings. Dashboard stats from real DB values only.

## 19. DATABASE AND D1 MIGRATIONS
Versioned migrations: users, uid_reservations, sessions, secondary_passwords, recovery_requests, recovery_codes, staff_roles, games, news, events, giftcodes, help_categories, help_articles, support_tickets, support_messages, audit_logs, site_settings.
Foreign keys, UNIQUE constraints, indexes, atomic/constraint-safe UID allocation, correct timestamps, prepared statements, migration history, backup/restore docs, no destructive migrations without approval. Optimize for free tier.

## 20. CLOUDFLARE FREE ARCHITECTURE
Use Pages Free, Pages Functions, D1 Free, Turnstile Free (if applicable), GitHub, static optimized assets.
Do not require VPS, Workers Paid, R2, paid SMTP/email API, paid AI, paid translation, Xsolla. $0/month within quotas; don't assume unlimited; caching, pagination, request limits, resource monitoring; no automatic upgrades.

## 21. SECURITY
Secure hashing; CSPRNG; session security; server-side authorization; RBAC; CSRF protection; XSS prevention; SQLi prevention; input validation; security headers; rate limiting; recovery abuse prevention; admin audit logging; sensitive-action reauth; session revocation; safe errors; secret management; account deletion controls. No plaintext secrets in GitHub. Never expose hidden giftcodes, internal auth state or private tickets publicly.

## 22. LEGAL PAGES
About, Contact, Privacy Policy, Terms of Service, Data Deletion Information — drafts for Owner review. Never invent company details, address, phone or social URLs.

## 23. TESTING REQUIREMENTS
Automated tests: registration; username uniqueness; UID regex; UID collisions; UID reservation after deletion; authentication; session expiration; password changes; secondary password setup; recovery request creation; admin recovery permissions; recovery code expiry; replay prevention; password reset; session revocation; giftcode visibility; unpublished giftcode confidentiality; ticket authorization; staff RBAC; English default; Vietnamese switching; translation persistence; migrations. Run tests and report accurately; never claim PASS without execution.

## 24. IMPLEMENTATION ORDER
1. Architecture & UI — audit, redesign, logo, EN/VI, responsive, buttons.
2. Public Content — Home, Games, News, Events, Gift Codes, Help, Legal.
3. Account System — registration, UID, login, sessions, overview, security, secondary password.
4. Recovery — request, Fanpage flow, admin verification, one-time code, new password, session revocation.
5. Admin & Support — panel, roles, CMS, giftcode publication, tickets, audit logs.
6. QA & Delivery — security review, tests, responsive & performance checks, deployment docs, Pull Request.

## 25. REQUIRED FINAL DELIVERABLES
1. Working frontend 2. EN/VI system 3. Official logo integration 4. Games Directory 5. News & Events 6. Gift Code Center 7. Help Center 8. Registration 9. 5-char UID system 10. Secure login/logout 11. Account Overview 12. Secondary Security Password 13. Manual Fanpage recovery 14. Admin recovery-code workflow 15. Support Tickets 16. Admin Panel 17. D1 migrations 18. Pages Functions APIs 19. Tests & results 20. Security docs 21. Cloudflare deployment instructions 22. GitHub Pull Request 23. Known limitations report.
Clearly distinguish working features from placeholders, untested features and pending integrations.

## 26. EXECUTION COMMAND
Audit the repository, use a development branch, implement in working code — not just a plan or mockup. Run tests, commit, create a Pull Request for Owner review. Do not deploy production or modify DNS before explicit Owner approval.
Final result: professional bilingual UniSoftGo Publisher Support Portal with secure website accounts, random 5-char uppercase alphanumeric UIDs, secondary security, manual Fanpage-assisted recovery, support tickets and public publication of existing game giftcodes — optimized for Cloudflare Pages Free.
