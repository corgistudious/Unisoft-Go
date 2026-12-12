-- UniSoftGo portal — initial schema (Cloudflare D1 / SQLite).
-- All timestamps are UTC ISO-8601 strings ("YYYY-MM-DDTHH:MM:SS.sssZ") written by the server.
PRAGMA foreign_keys = ON;

-- ───────────── Accounts ─────────────
CREATE TABLE users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,          -- internal immutable id (never shown)
  uid           TEXT NOT NULL UNIQUE CHECK (length(uid) = 5 AND uid NOT GLOB '*[^A-Z0-9]*'),
  username      TEXT NOT NULL,
  username_norm TEXT NOT NULL UNIQUE,                       -- lower-cased, case-insensitive uniqueness
  display_name  TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','deletion_requested')),
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  password_changed_at TEXT NOT NULL
);

-- Every UID ever issued. Rows are never deleted, so a UID can never be reused.
CREATE TABLE uid_reservations (
  uid         TEXT PRIMARY KEY CHECK (length(uid) = 5 AND uid NOT GLOB '*[^A-Z0-9]*'),
  user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reserved_at TEXT NOT NULL,
  released_at TEXT                                          -- set when the account is deleted (tombstone)
);

CREATE TABLE sessions (
  id          TEXT PRIMARY KEY,                             -- SHA-256 of the cookie token
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  expires_at  TEXT NOT NULL,
  reauth_at   TEXT,                                         -- last successful re-authentication
  user_agent  TEXT NOT NULL DEFAULT ''
);
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_expires ON sessions(expires_at);

CREATE TABLE secondary_passwords (
  user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  hash       TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- ───────────── Recovery ─────────────
CREATE TABLE recovery_requests (
  id            TEXT PRIMARY KEY,                           -- public Recovery Request ID, e.g. RR-7K2P9XQM
  user_id       INTEGER REFERENCES users(id) ON DELETE CASCADE, -- NULL when username did not match (anti-enumeration)
  method        TEXT NOT NULL CHECK (method IN ('creation_date','secondary_password')),
  verification  TEXT NOT NULL CHECK (verification IN ('matched','not_matched','no_account','locked')),
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','needs_info','approved','rejected','completed','expired')),
  staff_note    TEXT NOT NULL DEFAULT '',
  reviewed_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  expires_at    TEXT NOT NULL,
  ip_hash       TEXT NOT NULL DEFAULT ''
);
CREATE INDEX idx_recovery_status ON recovery_requests(status, created_at DESC);
CREATE INDEX idx_recovery_user ON recovery_requests(user_id);

CREATE TABLE recovery_codes (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id  TEXT NOT NULL REFERENCES recovery_requests(id) ON DELETE CASCADE,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash   TEXT NOT NULL,
  issued_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL,
  expires_at  TEXT NOT NULL,
  attempts    INTEGER NOT NULL DEFAULT 0,
  consumed_at TEXT,
  invalidated_at TEXT
);
CREATE INDEX idx_recovery_codes_req ON recovery_codes(request_id);

-- ───────────── Staff ─────────────
CREATE TABLE staff_roles (
  user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  role       TEXT NOT NULL CHECK (role IN ('owner','admin','moderator','support')),
  granted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_staff_role ON staff_roles(role);

-- ───────────── Content ─────────────
CREATE TABLE games (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  slug          TEXT NOT NULL UNIQUE,
  title         TEXT NOT NULL,
  logo_url      TEXT NOT NULL DEFAULT '',
  banner_url    TEXT NOT NULL DEFAULT '',
  cover_url     TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  description_vi TEXT NOT NULL DEFAULT '',
  genres        TEXT NOT NULL DEFAULT '',                   -- comma separated
  platforms     TEXT NOT NULL DEFAULT '',                   -- comma separated: ios,android,pc,web
  release_status TEXT NOT NULL DEFAULT 'in_development' CHECK (release_status IN ('in_development','coming_soon','beta','released','discontinued')),
  screenshots   TEXT NOT NULL DEFAULT '[]',                 -- JSON array of URLs
  trailer_url   TEXT NOT NULL DEFAULT '',
  version       TEXT NOT NULL DEFAULT '',
  download_links TEXT NOT NULL DEFAULT '{}',                -- JSON {ios, android, pc, web}
  play_url      TEXT NOT NULL DEFAULT '',
  featured      INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0,1)),
  is_new        INTEGER NOT NULL DEFAULT 0 CHECK (is_new IN (0,1)),
  sort_order    INTEGER NOT NULL DEFAULT 0,
  status        TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','hidden','archived')),
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE INDEX idx_games_public ON games(status, featured DESC, sort_order, id DESC);

CREATE TABLE news (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  slug        TEXT NOT NULL UNIQUE,
  game_id     INTEGER REFERENCES games(id) ON DELETE SET NULL,
  category    TEXT NOT NULL DEFAULT 'announcement' CHECK (category IN ('announcement','update','patch_notes','maintenance','developer')),
  title_en    TEXT NOT NULL,
  title_vi    TEXT NOT NULL DEFAULT '',
  summary_en  TEXT NOT NULL DEFAULT '',
  summary_vi  TEXT NOT NULL DEFAULT '',
  body_en     TEXT NOT NULL DEFAULT '',
  body_vi     TEXT NOT NULL DEFAULT '',
  image_url   TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','published','archived')),
  publish_at  TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX idx_news_public ON news(status, publish_at DESC);
CREATE INDEX idx_news_game ON news(game_id);

CREATE TABLE events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  slug        TEXT NOT NULL UNIQUE,
  game_id     INTEGER REFERENCES games(id) ON DELETE SET NULL,
  title_en    TEXT NOT NULL,
  title_vi    TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  description_vi TEXT NOT NULL DEFAULT '',
  rules_en    TEXT NOT NULL DEFAULT '',
  rules_vi    TEXT NOT NULL DEFAULT '',
  how_to_en   TEXT NOT NULL DEFAULT '',
  how_to_vi   TEXT NOT NULL DEFAULT '',
  rewards_en  TEXT NOT NULL DEFAULT '',
  rewards_vi  TEXT NOT NULL DEFAULT '',
  banner_url  TEXT NOT NULL DEFAULT '',
  starts_at   TEXT,
  ends_at     TEXT,
  status      TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','published','archived')),
  publish_at  TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX idx_events_public ON events(status, starts_at DESC);
CREATE INDEX idx_events_game ON events(game_id);

-- Shared codes copied from a game's own admin tools. The website never validates or redeems them.
CREATE TABLE giftcodes (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id     INTEGER NOT NULL REFERENCES games(id) ON DELETE RESTRICT,
  code        TEXT NOT NULL,
  title_en    TEXT NOT NULL,
  title_vi    TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  description_vi TEXT NOT NULL DEFAULT '',
  instructions_en TEXT NOT NULL DEFAULT '',
  instructions_vi TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','published','hidden','archived')),
  publish_at  TEXT,
  expires_at  TEXT,                                         -- "reported" expiry, as supplied by the game team
  created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  UNIQUE (game_id, code)
);
CREATE INDEX idx_giftcodes_public ON giftcodes(status, publish_at DESC);

CREATE TABLE help_categories (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  slug       TEXT NOT NULL UNIQUE,
  name_en    TEXT NOT NULL,
  name_vi    TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE help_articles (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  slug        TEXT NOT NULL UNIQUE,
  category_id INTEGER REFERENCES help_categories(id) ON DELETE SET NULL,
  game_id     INTEGER REFERENCES games(id) ON DELETE SET NULL,
  is_faq      INTEGER NOT NULL DEFAULT 0 CHECK (is_faq IN (0,1)),
  title_en    TEXT NOT NULL,
  title_vi    TEXT NOT NULL DEFAULT '',
  body_en     TEXT NOT NULL DEFAULT '',
  body_vi     TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX idx_help_public ON help_articles(status, category_id, sort_order);

-- ───────────── Support ─────────────
CREATE TABLE support_tickets (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  ref         TEXT NOT NULL UNIQUE,                         -- public reference, e.g. T-4G7KQ2
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id     INTEGER REFERENCES games(id) ON DELETE SET NULL,
  category    TEXT NOT NULL CHECK (category IN ('account','bug','technical','purchase','report','other')),
  subject     TEXT NOT NULL,
  ingame_uid  TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_review','waiting_for_player','resolved','closed')),
  assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX idx_tickets_user ON support_tickets(user_id, updated_at DESC);
CREATE INDEX idx_tickets_status ON support_tickets(status, updated_at DESC);

CREATE TABLE support_messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id  INTEGER NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  author_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  is_staff   INTEGER NOT NULL DEFAULT 0 CHECK (is_staff IN (0,1)),
  body       TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_messages_ticket ON support_messages(ticket_id, id);

-- ───────────── Operations ─────────────
CREATE TABLE audit_logs (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action     TEXT NOT NULL,
  target     TEXT NOT NULL DEFAULT '',
  detail     TEXT NOT NULL DEFAULT '',                      -- never contains passwords, codes or tokens
  ip_hash    TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX idx_audit_created ON audit_logs(created_at DESC);
CREATE INDEX idx_audit_actor ON audit_logs(actor_id);

CREATE TABLE site_settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL DEFAULT '',
  is_public  INTEGER NOT NULL DEFAULT 0 CHECK (is_public IN (0,1)),
  updated_at TEXT NOT NULL
);

-- Fixed-window rate limiter (keys are hashed; rows expire and are pruned opportunistically).
CREATE TABLE rate_limits (
  key          TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count        INTEGER NOT NULL
);

INSERT INTO site_settings (key, value, is_public, updated_at) VALUES
  ('fanpage_url', '', 1, '2026-12-10T00:00:00.000Z'),
  ('contact_email', '', 1, '2026-12-10T00:00:00.000Z'),
  ('company_name', 'UniSoftGo', 1, '2026-12-10T00:00:00.000Z'),
  ('company_location', 'United States', 1, '2026-12-10T00:00:00.000Z'),
  ('company_address', '', 1, '2026-12-10T00:00:00.000Z'),
  ('maintenance_notice_en', '', 1, '2026-12-10T00:00:00.000Z'),
  ('maintenance_notice_vi', '', 1, '2026-12-10T00:00:00.000Z');

INSERT INTO help_categories (slug, name_en, name_vi, sort_order, created_at, updated_at) VALUES
  ('account', 'Website account', 'Tài khoản website', 1, '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z'),
  ('technical', 'Technical troubleshooting', 'Khắc phục sự cố kỹ thuật', 2, '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z'),
  ('purchases', 'Purchases & in-app payments', 'Mua hàng & thanh toán trong ứng dụng', 3, '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z'),
  ('bugs', 'Bug reports & known issues', 'Báo lỗi & sự cố đã biết', 4, '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z'),
  ('maintenance', 'Maintenance', 'Bảo trì', 5, '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z');
