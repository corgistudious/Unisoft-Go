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
Never run `seed/dev_sample.sql` against the remote database.

## 3. Create the Pages project
Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git → `corgistudious/Unisoft-Go`
- Build command: `npm run build`
- Build output directory: `dist`
- Environment: Node 22
- Settings → Functions → D1 bindings: `DB` → `unisoftgo` (Production and Preview)

## 4. Secrets (Settings → Environment variables, type *Secret*)
| Name | Value |
|---|---|
| `OWNER_BOOTSTRAP_TOKEN` | random string, 32+ chars. Delete it after the Owner is set up. |
| `IP_HASH_SALT` | random string, 32+ chars |

Do **not** set `INSECURE_COOKIES` in Cloudflare.

## 5. First Owner
1. Open the site, register your account.
2. Go to `/admin` → *First-time Owner setup* → enter `OWNER_BOOTSTRAP_TOKEN`.
3. Remove the `OWNER_BOOTSTRAP_TOKEN` secret and redeploy.
4. Admin → Website settings: set the official Fanpage URL, support email, address (when confirmed).

## 6. Custom domain: unisoftgo.com
1. Add `unisoftgo.com` as a site in Cloudflare (Free plan) and switch the registrar's nameservers to the two Cloudflare nameservers shown.
2. Pages project → **Custom domains** → *Set up a custom domain* → `unisoftgo.com`. Cloudflare creates the DNS record and the SSL certificate automatically.
3. Add `www.unisoftgo.com` the same way, then redirect it to the apex: Cloudflare dashboard → **Rules → Redirect Rules** → *Redirect from WWW to root* template (301, preserve path & query).
4. SSL/TLS → Overview: **Full (strict)**. SSL/TLS → Edge Certificates: **Always Use HTTPS** on.
5. Check `https://unisoftgo.com/api/health` returns `{"ok":true,...}`.

The site already uses `https://unisoftgo.com` for canonical URLs, Open Graph, `robots.txt` and `sitemap.xml`. Session cookies use the `__Host-` prefix, so they only work over HTTPS on the exact host — always browse the apex domain.

## Backups & restore
```bash
npx wrangler d1 export unisoftgo --remote --output=backup-$(date +%F).sql   # backup
npx wrangler d1 time-travel info unisoftgo                                  # point-in-time (D1 Time Travel, 7 days on Free)
npx wrangler d1 time-travel restore unisoftgo --timestamp=<ISO time>        # restore — destructive, Owner approval required
```

## Free-tier notes
Pages Functions share the Workers Free quota (100k requests/day). D1 Free: 5 GB, 5M row reads/day, 100k row writes/day. The site keeps usage low with: static assets served by Pages (not Functions — `_routes.json` only routes `/api/*`), short public caching on read APIs, batched queries, pagination limits, sessions touched at most every 5 min, and opportunistic pruning of the rate-limit table. Monitor usage in the Cloudflare dashboard; nothing upgrades automatically.
