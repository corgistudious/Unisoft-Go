# UniSoftGo — Official Game Publisher Website

UniSoftGo is a game publisher based in the United States 🇺🇸. This repository is the official publisher information website: games, news, events, gift codes, help center, support & contact pages — in **English (default) and Vietnamese** with a VI / EN switch. There are **no player accounts**: visitors never sign up or sign in. Content is managed in a separate staff admin panel (admin.unisoftgo.com, Vietnamese by default) with role-based staff accounts.

Runs entirely on **Cloudflare Pages Free + Pages Functions + D1 Free**. No VPS, paid APIs, payment gateways, top-ups or game-server connections.

## Project layout
| Path | What |
|---|---|
| `public/` | Static SPA (vanilla ES modules, no framework): `index.html`, `css/app.css`, `js/` (router, i18n, pages), brand assets |
| `src/locales/en.json`, `vi.json` | All UI strings in English and Vietnamese (copied to `dist/locales/` by the build) |
| `src/server/` | API logic (public content, staff sign-in, content CMS, staff accounts, settings) |
| `functions/api/[[path]].js` | Pages Functions entry → `src/server/api.js` |
| `migrations/` | Versioned D1 migrations (`0001`–`0004`; all additive) |
| `seed/dev_sample.sql` | Sample data for **local preview only** |
| `tests/` | Node test suite (uses Node's built-in SQLite as a D1 stand-in) |
| `docs/` | Master prompt, design concept, security, deployment, known limitations |

## Develop locally
Requires Node.js 22.5+.
```bash
npm install
npm test                        # 55 automated tests
npm run build                   # public/ + locales → dist/ with content-hashed URLs (cache busting)
npm run db:migrate:local        # apply D1 migrations to the local DB
npm run db:seed:local           # optional sample games/news/code
npx wrangler pages dev dist --binding INSECURE_COOKIES=1 --binding SITE_MODE=all --binding OWNER_BOOTSTRAP_TOKEN=<any 24+ char string>
```
Open http://localhost:8788 for the website and http://localhost:8788/admin for the panel. The first time, use **Thiết lập lần đầu / First-time setup** on the panel's sign-in page: enter the bootstrap token and choose the Owner's username and password. The Owner then adds other staff under *Tài khoản nhân viên / Staff accounts*.

`SITE_MODE=all` serves the public site and the admin panel on one local host. In production the same build runs on two domains:
- **unisoftgo.com**: public website (no sign-in; admin and sign-in API disabled there)
- **admin.unisoftgo.com**: staff admin panel, same D1 database, so changes appear on the website immediately

To try the split locally, run with `--binding SITE_MODE=public` on one port and `--binding SITE_MODE=admin --port 8789 --inspector-port 9330` on another.

## Deploy
See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). **Production deploys and DNS changes require Owner approval.**

## Docs
- [Design concept](docs/DESIGN_CONCEPT.md) · [Master prompt V5](docs/MASTER_PROMPT_V5.md)
- [Security](docs/SECURITY.md) · [Deployment](docs/DEPLOYMENT.md) · [Known limitations & test results](docs/KNOWN_LIMITATIONS.md)
