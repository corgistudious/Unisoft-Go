-- LOCAL DEVELOPMENT / PREVIEW SAMPLE DATA ONLY. Never run against the production database.
-- Uses the working titles that were already listed in this repository; no real dates, stats or codes.
INSERT INTO games (slug, title, description_en, description_vi, genres, platforms, release_status, featured, is_new, sort_order, status, created_at, updated_at) VALUES
 ('immortal-story', 'Immortal Story', 'Sample description for local preview.', 'Mô tả mẫu cho bản xem thử.', 'MMORPG,RPG', 'ios,android', 'in_development', 1, 1, 1, 'published', '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z'),
 ('pet-star-trading-duel', 'Pet Star: Trading Duel', 'Sample description for local preview.', '', 'RPG,Card', 'ios,android', 'in_development', 1, 0, 2, 'published', '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z'),
 ('my-breads-story', 'My Breads Story', 'Sample description for local preview.', '', 'Simulation', 'ios,android,pc', 'coming_soon', 0, 0, 3, 'published', '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z'),
 ('tales-mystery', 'Tales Mystery', 'Sample description for local preview.', '', 'Puzzle,Adventure', 'pc,web', 'coming_soon', 0, 0, 4, 'published', '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z');
INSERT INTO news (slug, game_id, category, title_en, title_vi, summary_en, summary_vi, body_en, status, publish_at, created_at, updated_at) VALUES
 ('sample-announcement', 1, 'announcement', 'Sample announcement for local preview', 'Thông báo mẫu cho bản xem thử', 'This post only exists in the local development seed.', 'Bài viết này chỉ có trong dữ liệu mẫu.', 'Replace with official content from the Admin panel.', 'published', '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z');
INSERT INTO giftcodes (game_id, code, title_en, title_vi, description_en, instructions_en, status, publish_at, created_at, updated_at) VALUES
 (1, 'SAMPLE-CODE', 'Sample code (preview only)', 'Mã mẫu (chỉ xem thử)', 'Not a real code.', 'Open the game › Settings › Gift code, paste and confirm.', 'published', '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z');
