# UniSoftGo — Official Game Publisher & Player Support Portal

UniSoftGo is a video game publisher based in the United States 🇺🇸. This repository is the bilingual (English default, Vietnamese optional) website: games, news, events, gift codes, help center, website-only accounts with 5-character UIDs, Fanpage-assisted password recovery, support tickets and a role-based admin panel.

Runs entirely on **Cloudflare Pages Free + Pages Functions + D1 Free**. No VPS, paid APIs, payment gateways, top-ups or game-server connections.

## Project layout
| Path | What |
|---|---|
| `public/` | Static SPA (vanilla ES modules, no framework): `index.html`, `css/app.css`, `js/` (router, i18n, pages), brand assets |
| `src/locales/en.json`, `vi.json` | All UI strings (copied to `dist/locales/` by the build) |
| `src/server/` | API logic (auth, account/UID, recovery, content CMS, tickets, admin) |
| `functions/api/[[path]].js` | Pages Functions entry → `src/server/api.js` |
| `migrations/` | Versioned D1 migrations (`0001_initial.sql`, `0002_help_content.sql`) |
| `seed/dev_sample.sql` | Sample data for **local preview only** |
| `tests/` | Node test suite (uses Node's built-in SQLite as a D1 stand-in) |
| `docs/` | Master prompt, design concept, security, deployment, known limitations |

## Develop locally
Requires Node.js 22.5+.
```bash
npm install
npm test                        # 50 automated tests
npm run build                   # public/ + locales → dist/
npm run db:migrate:local        # apply D1 migrations to the local DB
npm run db:seed:local           # optional sample games/news/code
npx wrangler pages dev dist --binding INSECURE_COOKIES=1 --binding SITE_MODE=all --binding OWNER_BOOTSTRAP_TOKEN=<any 24+ char string>
```
Open http://localhost:8788, register an account, then go to `/admin` → "First-time Owner setup" and enter the bootstrap token.

`SITE_MODE=all` serves the public site and the admin panel on one local host. In production the same build runs on two domains:
- **unisoftgo.com**: public website (admin API disabled there)
- **admin.unisoftgo.com**: staff admin panel, same D1 database, so changes appear on the website immediately

To try the split locally, run with `--binding SITE_MODE=public` on one port and `--binding SITE_MODE=admin --port 8789 --inspector-port 9330` on another.

## Deploy
See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). **Production deploys and DNS changes require Owner approval.**

## Docs
- [Design concept](docs/DESIGN_CONCEPT.md) · [Master prompt V5](docs/MASTER_PROMPT_V5.md)
- [Security](docs/SECURITY.md) · [Deployment](docs/DEPLOYMENT.md) · [Known limitations & test results](docs/KNOWN_LIMITATIONS.md)
