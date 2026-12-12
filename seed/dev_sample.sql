-- LOCAL DEVELOPMENT / PREVIEW SAMPLE DATA ONLY. Never run against the production database.
-- One sample game (My Breads Story) so the featured section can be previewed. No real dates, stats or codes.
INSERT INTO games (slug, title, description_en, genres, platforms, release_status, featured, is_new, sort_order, status, created_at, updated_at) VALUES
 ('my-breads-story', 'My Breads Story', 'Sample description for local preview. Replace with the official description from the Admin panel.', 'Simulation,Casual', 'ios,android', 'coming_soon', 1, 1, 1, 'published', '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z');
INSERT INTO news (slug, game_id, category, title_en, summary_en, body_en, status, publish_at, created_at, updated_at) VALUES
 ('sample-announcement', 1, 'announcement', 'Sample announcement for local preview', 'This post only exists in the local development seed.', 'Replace with official content from the Admin panel.', 'published', '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z');
INSERT INTO giftcodes (game_id, code, title_en, description_en, instructions_en, status, publish_at, created_at, updated_at) VALUES
 (1, 'SAMPLE-CODE', 'Sample code (preview only)', 'Not a real code.', 'Open the game › Settings › Gift code, paste and confirm.', 'published', '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z');
