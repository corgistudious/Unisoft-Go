-- 0003: Master Prompt V6 — English-only portal, featured news, event types, extra Help Center
-- categories and optional social links. Additive only: nothing is dropped or deleted.
-- Legacy *_vi columns from 0001/0002 stay in place (dropping columns is destructive) but are no
-- longer read, written or returned by the application.

ALTER TABLE news ADD COLUMN featured INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0,1));
CREATE INDEX idx_news_featured ON news(featured DESC, publish_at DESC);

ALTER TABLE events ADD COLUMN event_type TEXT NOT NULL DEFAULT 'publisher'
  CHECK (event_type IN ('publisher','game','seasonal','community','maintenance'));
CREATE INDEX idx_events_type ON events(event_type, starts_at DESC);

-- Vietnamese maintenance notice is no longer shown or exposed publicly.
UPDATE site_settings SET is_public = 0 WHERE key = 'maintenance_notice_vi';

-- Optional official social links (empty = hidden). Owner sets them in Admin → Site settings.
INSERT OR IGNORE INTO site_settings (key, value, is_public, updated_at) VALUES
  ('social_youtube', '', 1, '2026-12-10T00:00:00.000Z'),
  ('social_x', '', 1, '2026-12-10T00:00:00.000Z'),
  ('social_discord', '', 1, '2026-12-10T00:00:00.000Z'),
  ('social_tiktok', '', 1, '2026-12-10T00:00:00.000Z'),
  ('social_instagram', '', 1, '2026-12-10T00:00:00.000Z');

-- Help Center sections required by V6 (FAQ, troubleshooting, account, technical, bug reporting,
-- game-specific help, purchase/IAP information, maintenance, known issues).
UPDATE help_categories SET name_en = 'Account assistance' WHERE slug = 'account';
UPDATE help_categories SET name_en = 'Technical support & troubleshooting' WHERE slug = 'technical';
UPDATE help_categories SET name_en = 'Purchase & in-app purchase support' WHERE slug = 'purchases';
UPDATE help_categories SET name_en = 'Bug reporting' WHERE slug = 'bugs';
UPDATE help_categories SET name_en = 'Maintenance announcements' WHERE slug = 'maintenance';
INSERT OR IGNORE INTO help_categories (slug, name_en, sort_order, created_at, updated_at) VALUES
  ('faq', 'Frequently asked questions', 0, '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z'),
  ('game-help', 'Game-specific help', 6, '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z'),
  ('known-issues', 'Known issues', 7, '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z');
