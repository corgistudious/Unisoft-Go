# UniSoftGo — UI Design Concept (Reference: ~90% layout match)

> Owner instruction (2026-12-10): "Phải giống như concept 90% nha — lưu lại trước, làm sau."
> The UI must match the supplied concept screenshots ~90% in **layout, structure, spacing,
> component shapes and interaction patterns**. Saved now; implementation comes later.

Reference screenshots (mobile, ~390 px wide viewport): `docs/concept/1.jpg` … `docs/concept/5.jpg`.

## Important adaptation rules

The concept screenshots are a third-party portal (LotaGame / lotasoft.vn), used **only as a
layout reference**. When implementing:

- **Do NOT copy** their logo, name, game art, characters, banners, text, company info, hotline,
  addresses or licence numbers. All of those are replaced by UniSoftGo assets / Admin-managed content.
- **Colors**: concept uses purple + orange accents → map to UniSoftGo palette
  (Primary Blue `#1687EF`, Electric Blue `#278EFF`, Cyan `#38D9FF`, Deep Navy `#071428`,
  Dark Blue `#10284C`, Secondary Text `#AFC4DF`). Concept's gradient underline
  (purple→orange) → blue→cyan gradient.
- **No top-up / payments** (forbidden by Master Prompt §1): every "Nạp game / Nạp L Xu / Nạp ngay /
  Nạp nhanh / Lịch sử GD" element is repurposed as listed below.

## Screen-by-screen spec (Home, mobile)

### 1. Header (sticky) — `1.jpg`
- Left: logo (icon + wordmark). → UniSoftGo official "U + play triangle" logo.
- Right: three circular outlined icon buttons, equal size (~44 px): **Search**, **Theme toggle
  (moon/sun)**, **Account (user icon, filled light background)**.
- V6: English only — no language selector.
- White/frosted background, thin bottom border.

### 2. Hero featured-game banner — `1.jpg`
- Large rounded card (radius ~28 px), full content width, game key-art background.
- Bottom overlay bar (dark translucent, rounded): game icon (rounded square) + game name +
  two pill buttons.
  - Concept: "Nạp game" (orange) + "Chơi ngay" (purple).
  - UniSoftGo: **"View details"** (cyan/white raised) + **"Play now / Download"**
    (primary blue raised) — links only from Admin-managed official URLs.

### 3. Quick-action tiles — `1.jpg`
- 2-column grid of white rounded cards with soft border; each = tinted rounded-square icon + label.
- Then one full-width tile.
- Concept: Nạp game | Nạp L Xu / Lịch sử GD.
- UniSoftGo: **Gift Codes** | **Events** / full-width **Support Tickets** (or Help Center).

### 4. "Featured games" section — `1.jpg`, `2.jpg`
- Section title (bold, large) with short gradient underline bar beneath.
- Right: outlined pill "View all →".
- Horizontal filter chips: active = dark filled pill, others = outlined pill, uppercase
  letter-spaced labels (ALL / genre chips from DB). Horizontally scrollable on small screens.
- Game cards: 2-column grid, tall portrait art card (radius ~24 px), "NEW" badge top-left
  (teal/blue pill), below the card: title (bold) + genres joined by " • " (muted).

### 5. "Quick search" section — `2.jpg`, `3.jpg`
- Concept "Nạp nhanh" (quick top-up) → UniSoftGo **"Quick Gift Codes"** / "Find a game".
- Full-width rounded search input with search icon ("Enter game name").
- Small game tiles (2–3 columns): game icon, name, outlined soft pill button.
  - Concept "Nạp ngay" → **"Get codes"** (opens `/giftcodes?game=...`).

### 6. "News & events" section — `3.jpg`
- Title + gradient underline + "View all →" pill.
- Large news card: full-bleed image, dark gradient overlay bottom, category pill
  ("Game news") + date, UPPERCASE bold headline (2 lines clamp), excerpt (2 lines clamp).
- Further cards / carousel below.

### 7. Footer — `4.jpg`, `5.jpg`
- Top gradient hairline; deep navy background (`#071428`).
- V6 replaces the concept's footer copy: logo, then **About UniSoftGo** and **Play Responsibly**
  with the exact Owner-supplied text; links to Privacy, Terms, Contact, Help Center, Support;
  optional social links; `© 2026 UniSoftGo. All rights reserved.` Light palette in Light Mode,
  deep navy in Dark Mode.
- 2-column link groups with uppercase headings:
  EXPLORE (Games, News, Gift Codes) · SUPPORT (Help Center, FAQ, Contact) ·
  POLICIES (Terms of Service, Privacy Policy, Data Deletion) · COMPANY (About, Partnership, Contact).
- Divider, then company block: **only Owner-supplied details** (no invented address/licence/hotline —
  render placeholders hidden until configured in Site Settings).
- Bottom bar: "© 2026 UniSoftGo. All rights reserved." + Terms · Privacy links.

### 8. Mobile bottom navigation — all screenshots
- Fixed bottom, white/frosted, 5 slots, icon above label, active = primary color + gradient
  indicator bar above the active item.
- Center slot = **raised circular floating button** (larger, gradient, shadow) overlapping the bar top.
- Concept: Trang chủ · Trò chơi · **(Nạp)** · Tin tức · Tài khoản.
- UniSoftGo: **Home · Games · (Gift Codes — center FAB, gift icon) · News · Account**.
- Respect `env(safe-area-inset-bottom)`; add bottom padding to page content.

## Global style tokens (derived from concept)
- Page background: very light lavender-grey → use light blue-grey `#F3F6FB` (light) / `#071428` (dark).
- Cards: white, 1 px border `#E3E8F2`, radius 20–28 px, soft shadow.
- Pills/buttons: fully rounded (999 px); raised 3D style per Master Prompt §3.
- Typography: geometric sans (e.g. "Be Vietnam Pro" / "Plus Jakarta Sans", full Vietnamese support),
  headings 700–800 weight.
- Section title underline: 56×4 px rounded gradient bar.
- Desktop: same components, wider grid (3–4 game cards per row), top nav replaces bottom bar.

## Status
- [x] Concept saved (this file + `docs/concept/*.jpg`)
- [x] Master Prompt V5 saved (`docs/MASTER_PROMPT_V5.md`)
- [x] Implementation — v2 portal built to this spec
- [x] Official logo (Owner-supplied, 2026-12-10) used as the single brand mark everywhere: `public/assets/brand/` (transparent PNG/WebP; favicon is a crop of the same logo)
