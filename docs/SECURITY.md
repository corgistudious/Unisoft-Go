# Security overview

| Area | Implementation |
|---|---|
| Passwords | PBKDF2-SHA256, 100,000 iterations (Workers' Web Crypto maximum), 16-byte random salt per hash, constant-time compare. Min 10 chars, letters + digits, must not contain the username. Never logged or returned. |
| No player accounts | The public website has no sign-up, sign-in, tickets or recovery; those endpoints return 404 and the public host sets no cookies. Old tables stay in the database (no destructive migration) but are unused. |
| Sessions | 32-byte random token in a `__Host-usg_session` cookie (HttpOnly, Secure, SameSite=Lax, Path=/). Only SHA-256 of the token is stored. 7-day absolute, 2-day idle expiry. Staff only. Revoked on password change (other devices), password reset by Owner/Admin (all), suspension and role change; a session whose account lost its staff role stops counting immediately. Nothing in localStorage. |
| Staff UID | 5 chars `[A-Z0-9]`, CSPRNG with rejection sampling (uniform over 36). Allocation = one D1 batch (transaction) inserting into `uid_reservations` (PK) + `users` (UNIQUE) — collision rolls back and retries (max 12), no check-then-insert. `uid_reservations` rows are never deleted → UIDs are never reused. DB `CHECK` constraints enforce the format. |
| Authorization | Every handler checks the session server-side. RBAC rank owner > admin > moderator > support. Sign-in requires a staff role (otherwise the same `invalid_credentials` answer as a wrong password). The first Owner account is created once via the bootstrap secret (`OWNER_BOOTSTRAP_TOKEN`) while no Owner exists; Owner role can't be granted, changed or removed via API. Owner creates admin/moderator/support accounts, Admin creates moderator/support; creating staff, changing roles and resetting passwords need a password confirmation within 10 min; nobody can act on an equal/higher role. |
| Admin domain isolation | The staff panel runs on `admin.unisoftgo.com`; the router refuses every `/api/admin/*` route (404) on the public host, and on the admin host only allows health, settings, sign-in/out/re-auth, `auth/me` and the admin API. The public host also refuses every `/api/auth/*` route. The admin host sends `noindex` + `no-store`. Optional extra gate: Cloudflare Access on the admin host. |
| Owner-configured links | Fanpage must be https on facebook.com/fb.com; optional social links must be https on the platform's own domain (youtube.com, x.com/twitter.com, discord.gg/discord.com, tiktok.com, instagram.com). Only the Owner can change site settings; unknown setting keys are ignored. |
| Languages | Website VI/EN choice is stored only as `usg.lang` (`'vi'`/`'en'`, anything else ignored) in localStorage; no cookie. Content has `*_vi` and `*_en` fields from a server-side whitelist; at least one title is required. |
| Gift codes | Public endpoints only return `published` or due `scheduled` codes of `published` games. Drafts/hidden/archived/future codes are never in public responses (tested). Codes are not written into audit logs. |
| CSRF | All writes must be `application/json` and same-origin (`Origin` checked). SameSite=Lax cookie. |
| XSS | All dynamic HTML goes through an auto-escaping `html` template; URLs from data must be `https:` or same-site paths (`safeUrl`) and are validated server-side too. Strict CSP (no inline scripts except the hashed theme bootstrap). |
| SQL injection | Prepared statements everywhere; dynamic column lists come from server-side whitelists. LIKE patterns are escaped. |
| Rate limits (D1 fixed window) | Login 20/10 min/IP and 8/15 min/username · Re-auth 8/15 min · Owner setup 5/h/IP · Staff creation 20/h · Password change 6/15 min. |
| Headers | CSP, HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, COOP (`public/_headers`); API responses add `no-store`. |
| Audit log | Staff logins (incl. failures and non-staff attempts), Owner setup, staff creation, password changes/resets, all CMS/role/settings actions. Stores actor, action, target, salted IP hash — never secrets. |
| Secrets | None committed. `OWNER_BOOTSTRAP_TOKEN`, `IP_HASH_SALT` are Cloudflare secrets. `INSECURE_COOKIES=1` is for local dev only and must never be set in production. |

Reporting: please contact the Owner directly (official email or Fanpage); do not post vulnerabilities publicly.
