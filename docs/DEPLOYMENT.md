# Cloudflare deployment (Free plan)

> Do **not** deploy to production or change DNS for unisoftgo.com without explicit Owner approval.

## 1. Create the D1 database
```bash
npx wrangler login
npx wrangler d1 create unisoftgo
```
Put the printed `database_id` into `wrangler.toml` (replace `REPLACE_WITH_YOUR_D1_DATABASE_ID`).

## 2. Apply migrations (review first!)
```bash
npx wrangler d1 migrations apply unisoftgo --remote
```
This applies every migration not yet applied (`0001`–`0004`, additive only: new columns, categories and settings; nothing is dropped). Back up first if the database already holds real data:
```bash
npx wrangler d1 export unisoftgo --remote --output=backup-before-migrate.sql
```
Never run `seed/dev_sample.sql` against the remote database.

## 3. Create the Pages project
Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git → `corgistudious/Unisoft-Go`
- Build command: `npm run build`
- Build output directory: `dist`
- Environment: Node 22
- Settings → Functions → D1 bindings: `DB` → `unisoftgo` (Production and Preview)

### Automatic cache busting (nothing to configure)
`npm run build` gives every changed file a new URL, so after each deployment browsers load the new files on their next page load. No cache purge or hard refresh is needed.

| Built file | URL | Browser/CDN cache |
|---|---|---|
| HTML (`/`, every page route) | stable | `no-cache` (revalidated on every visit) |
| JavaScript modules, including indirectly and lazily imported ones | `/js/<version>/…` (version = hash of all modules) | 1 year, `immutable` |
| CSS | `/css/app.<hash>.css` | 1 year, `immutable` |
| Language files | `/locales/<vi\|en>.<hash>.json` | 1 year, `immutable` |
| Images | `/assets/…?v=<hash>` | 7 days |
| `/api/*` | — | `no-store` |

- The same rules apply to unisoftgo.com and admin.unisoftgo.com (one build, one `_headers` file).
- A tab opened before a deployment that then needs a file from the old build (for example opening the admin panel) reloads itself once and continues on the new build.
- Files from an old build answer `404`, never the HTML page.
- The build is plain Node (no shell commands), so it gives the same URLs on Windows, Linux and Cloudflare Pages; `.gitattributes` keeps LF line endings. Uses only Cloudflare Pages Free features (static files and `_headers`), so there is no extra cost.
- Check after a deployment: view the page source. `<meta name="usg-build">` shows the build version, which matches the `/js/<version>/app.js` path.

## 4. Secrets (Settings → Environment variables, type *Secret*)
| Name | Value |
|---|---|
| `OWNER_BOOTSTRAP_TOKEN` | random string, 32+ chars. Delete it after the Owner is set up. |
| `IP_HASH_SALT` | random string, 32+ chars |

Do **not** set `INSECURE_COOKIES` in Cloudflare.

## 5. First Owner
The website has no public sign-up; the Owner account is created once on the admin domain.
1. Open `https://admin.unisoftgo.com/setup` (or the *Thiết lập lần đầu* link on the sign-in page).
2. Enter `OWNER_BOOTSTRAP_TOKEN`, your display name, a username and a password → **Tạo tài khoản Chủ sở hữu**. This only works while no Owner exists.
3. Remove the `OWNER_BOOTSTRAP_TOKEN` secret and redeploy.
4. Staff: Admin → *Tài khoản nhân viên* → add each staff member with a temporary password and a role; they change it under *Tài khoản của tôi*. A forgotten staff password is reset by the Owner/Admin there.
5. Admin → Website settings: set the official Fanpage URL, support email, address (when confirmed). Admin → Games / News / Events / Gift codes: add your real content.

## 6. Custom domain: unisoftgo.com
1. Add `unisoftgo.com` as a site in Cloudflare (Free plan) and switch the registrar's nameservers to the two Cloudflare nameservers shown.
2. Pages project → **Custom domains** → *Set up a custom domain* → `unisoftgo.com`. Cloudflare creates the DNS record and the SSL certificate automatically.
3. Add `www.unisoftgo.com` the same way, then redirect it to the apex: Cloudflare dashboard → **Rules → Redirect Rules** → *Redirect from WWW to root* template (301, preserve path & query).
4. SSL/TLS → Overview: **Full (strict)**. SSL/TLS → Edge Certificates: **Always Use HTTPS** on.
5. Check `https://unisoftgo.com/api/health` returns `{"ok":true,...}`.

The site already uses `https://unisoftgo.com` for canonical URLs, Open Graph, `robots.txt` and `sitemap.xml`. Session cookies use the `__Host-` prefix, so they only work over HTTPS on the exact host — always browse the apex domain.

## 7. Admin panel: admin.unisoftgo.com
The admin panel is a **separate site on its own domain that manages the same website**: one codebase, one Pages project, one D1 database. Anything saved at `admin.unisoftgo.com` appears on `unisoftgo.com` immediately.

1. Same Pages project → **Custom domains** → *Set up a custom domain* → `admin.unisoftgo.com`.
2. Nothing else to configure: the server detects the host name.
   - `unisoftgo.com` → public site only, no sign-in. Every `/api/admin/*` and `/api/auth/*` endpoint answers **404** there, and `unisoftgo.com/admin/...` links redirect to `admin.unisoftgo.com/...`.
   - `admin.unisoftgo.com` → staff panel only (staff sign-in + admin API). Public content APIs answer 404 there. Only accounts with a staff role can sign in.
3. Session cookies use the `__Host-` prefix and only exist on `admin.unisoftgo.com`; the public website sets no cookies.
4. The admin domain sends `X-Robots-Tag: noindex`. Its pages are `no-cache` and every API response (sign-in, data) is `no-store`; only the content-hashed JS/CSS/language files are cached, the same as on unisoftgo.com.
5. Optional hardening (Free plan): Cloudflare **Zero Trust → Access** → add a self-hosted application for `admin.unisoftgo.com` (up to 50 users free) so only staff email addresses can even reach the login page.

Optional variables (Settings → Environment variables, plain text) — only needed if you use other domains:
| Name | Default | Purpose |
|---|---|---|
| `PUBLIC_URL` | `https://unisoftgo.com` | Public site address used for links from the admin panel |
| `ADMIN_URL` | `https://admin.unisoftgo.com` | Admin host; requests to this host name run in admin mode |
| `SITE_MODE` | auto | `public` / `admin` / `all`. Leave **unset** in production. `all` (both on one host) is for local development only. |

Alternative: a second Pages project named e.g. `unisoftgo-admin` from the same repo with the same D1 binding `DB` → `unisoftgo` and `SITE_MODE=admin`; its `*-admin.pages.dev` preview is detected automatically. One project is simpler and recommended.

## Backups & restore
```bash
npx wrangler d1 export unisoftgo --remote --output=backup-$(date +%F).sql   # backup
npx wrangler d1 time-travel info unisoftgo                                  # point-in-time (D1 Time Travel, 7 days on Free)
npx wrangler d1 time-travel restore unisoftgo --timestamp=<ISO time>        # restore — destructive, Owner approval required
```

## Free-tier notes
Pages Functions share the Workers Free quota (100k requests/day). D1 Free: 5 GB, 5M row reads/day, 100k row writes/day. The site keeps usage low with: static assets served by Pages (not Functions — `_routes.json` only routes `/api/*`), short public caching on read APIs, batched queries, pagination limits, sessions touched at most every 5 min, and opportunistic pruning of the rate-limit table. Monitor usage in the Cloudflare dashboard; nothing upgrades automatically.
