# UniSoftGo — English-only Cloudflare Pages site

This repository contains the **public preview** of the UniSoftGo publishing portal, using the **Cloudflare Pages Free** deployment model. All public website content is in English. Language switching is intentionally disabled.

## Features
- Responsive dark/light site, game catalog and search, news, events, support and UniSoftGo ID preview
- Raised blue/cyan buttons and mobile bottom navigation
- Read-only /api/news and /api/events endpoints powered by optional D1 binding
- No paid APIs, VPS, wallet, top-up, Xsolla or automatic paid upgrades

## Run locally
1. Install Node.js 22+, then `npm install`.
2. Run `npm run dev`.
3. Open the local URL printed by Wrangler.
4. Run `npm run check` for syntax checks.

## Optional D1
Create a free D1 database using Cloudflare, copy its database ID into `wrangler.toml` (uncomment the binding), then run:
`npx wrangler d1 execute unisoftgo --local --file=schema.sql`
Run with `--remote` instead of `--local` only after carefully reviewing production changes.

## Deploy to Cloudflare Pages
Connect this private GitHub repository to Cloudflare Pages; build command: **none**, build output directory: **public**, root directory: **/**. Alternatively use `npm run deploy` with Wrangler after login. Configure `unisoftgo.com` as a custom domain in the Cloudflare dashboard.

## Security / launch status
This is a **public-facing preview**, not production-ready authentication software. Registration and game account linking are disabled pending server-side identity verification, email sender setup, abuse prevention, audit logs, and integration with actual game backends. No Cloudflare account, domain or database has been provisioned by this code. Never commit secrets to GitHub.

## Artwork
The current site uses a CSS play-button monogram and emoji placeholders. The approved high-resolution brand logo and original game images should be uploaded separately when the binary assets can be committed.
