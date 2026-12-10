# Security overview

| Area | Implementation |
|---|---|
| Passwords | PBKDF2-SHA256, 100,000 iterations (Workers' Web Crypto maximum), 16-byte random salt per hash, constant-time compare. Min 10 chars, letters + digits, must not contain the username. Never logged or returned. |
| Secondary password | Same hashing, separate table. Must differ from the primary (both directions). Setting/changing requires re-auth within 10 min. Cannot sign in. Verified only server-side during recovery, max 5 guesses / account / day. |
| Sessions | 32-byte random token in a `__Host-usg_session` cookie (HttpOnly, Secure, SameSite=Lax, Path=/). Only SHA-256 of the token is stored. 7-day absolute, 2-day idle expiry. Revoked on password change (other devices), recovery (all), suspension and role change. Nothing in localStorage. |
| Public UID | 5 chars `[A-Z0-9]`, CSPRNG with rejection sampling (uniform over 36). Allocation = one D1 batch (transaction) inserting into `uid_reservations` (PK) + `users` (UNIQUE) — collision rolls back and retries (max 12), no check-then-insert. `uid_reservations` rows are never deleted → UIDs are never reused. DB `CHECK` constraints enforce the format. |
| Recovery | Generic response for all usernames/outcomes (anti-enumeration and no guessing oracle). Submitted values are never stored. Only Admin/Owner can issue codes, only with an explicit ownership attestation + evidence note, never for their own account, never for an Owner unless Owner. Code: 10 chars (~49 bits), SHA-256 hashed bound to the request, 10-min expiry, 5 attempts, single-use (conditional UPDATE prevents replay races), reissue invalidates the previous code. |
| Authorization | Every handler checks the session server-side. RBAC rank owner > admin > moderator > support. Owner only via one-time bootstrap secret (`OWNER_BOOTSTRAP_TOKEN`) while no Owner exists; Owner role can't be granted, changed or removed via API; lower roles can't act on equal/higher roles. Tickets: players only see their own (404 otherwise); Support sees unassigned or own-assigned tickets. |
| Admin domain isolation | The staff panel runs on `admin.unisoftgo.com`; the router refuses every `/api/admin/*` route (404) on the public host, and on the admin host only allows health, settings, sign-in/out/re-auth, `auth/me` and the admin API. `__Host-` cookies keep the two sessions separate. The admin host sends `noindex` + `no-store`. Optional extra gate: Cloudflare Access on the admin host. |
| Owner-configured links | Fanpage must be https on facebook.com/fb.com; optional social links must be https on the platform's own domain (youtube.com, x.com/twitter.com, discord.gg/discord.com, tiktok.com, instagram.com). Only the Owner can change site settings; unknown setting keys are ignored. |
| English-only content | The CMS whitelist accepts only English (`*_en`) fields; legacy `*_vi` columns from the earlier schema are never read, written or returned (tests enforce this). |
| Gift codes | Public endpoints only return `published` or due `scheduled` codes of `published` games. Drafts/hidden/archived/future codes are never in public responses (tested). Codes are not written into audit logs. |
| CSRF | All writes must be `application/json` and same-origin (`Origin` checked). SameSite=Lax cookie. |
| XSS | All dynamic HTML goes through an auto-escaping `html` template; URLs from data must be `https:` or same-site paths (`safeUrl`) and are validated server-side too. Strict CSP (no inline scripts except the hashed theme bootstrap). |
| SQL injection | Prepared statements everywhere; dynamic column lists come from server-side whitelists. LIKE patterns are escaped. |
| Rate limits (D1 fixed window) | Register 5/h/IP · Login 20/10 min/IP and 8/15 min/username · Re-auth 8/15 min · Recovery 5/h/IP, 3/day/account · Recovery completion 10/h/IP · Tickets 5/h, replies 30/h. |
| Headers | CSP, HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, COOP (`public/_headers`); API responses add `no-store`. |
| Audit log | Registration, logins (incl. failures), password/secondary changes, recovery events, all admin CMS/user/role/settings actions. Stores actor, action, target, salted IP hash — never secrets. |
| Secrets | None committed. `OWNER_BOOTSTRAP_TOKEN`, `IP_HASH_SALT` are Cloudflare secrets. `INSECURE_COOKIES=1` is for local dev only and must never be set in production. |

Reporting: please open a private support ticket or contact the Owner directly; do not post vulnerabilities publicly.
