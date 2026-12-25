-- 0004: Website without player accounts + English/Vietnamese website again.
-- Additive / non-destructive only: no table or column is dropped and no row is deleted.
--  * Player accounts, support tickets and account recovery are no longer offered on the website.
--    Their tables (users, sessions, support_tickets, recovery_requests, ...) stay in place; the
--    `users` table is still used for staff accounts of the admin panel.
--  * Help articles that only described website accounts are archived (hidden, not deleted).
--  * Articles that pointed to support tickets now point to the official Fanpage / contact email.
--  * The Vietnamese maintenance notice is public again (the website has a VI/EN switch).

UPDATE site_settings SET is_public = 1 WHERE key = 'maintenance_notice_vi';

UPDATE help_articles SET status = 'archived', updated_at = '2026-12-22T00:00:00.000Z'
 WHERE slug IN ('what-is-a-unisoftgo-account', 'what-is-my-uid', 'secondary-security-password', 'forgot-password');

UPDATE help_categories SET name_en = 'Game account help', name_vi = 'Hỗ trợ tài khoản trong game' WHERE slug = 'account';
UPDATE help_categories SET name_vi = 'Hỗ trợ kỹ thuật & khắc phục sự cố' WHERE slug = 'technical';
UPDATE help_categories SET name_vi = 'Hỗ trợ mua hàng & giao dịch trong ứng dụng' WHERE slug = 'purchases';
UPDATE help_categories SET name_vi = 'Báo lỗi' WHERE slug = 'bugs';
UPDATE help_categories SET name_vi = 'Thông báo bảo trì' WHERE slug = 'maintenance';
UPDATE help_categories SET name_vi = 'Câu hỏi thường gặp' WHERE slug = 'faq';
UPDATE help_categories SET name_vi = 'Hỗ trợ theo từng game' WHERE slug = 'game-help';
UPDATE help_categories SET name_vi = 'Sự cố đã biết' WHERE slug = 'known-issues';

UPDATE help_articles SET updated_at = '2026-12-22T00:00:00.000Z',
  body_en = 'This website does not sell anything. Purchases inside our games are processed by the game and the app store you used (such as the App Store or Google Play).

If an item did not arrive, first restart the game and check your connection. If it is still missing, contact us through our official Fanpage or contact email (see the Contact page) with the game name, your in-game ID and the purchase date. Do not send passwords or full payment card details. Refund requests are handled under the policy of the store where you paid.',
  body_vi = 'Website không bán bất kỳ sản phẩm nào. Giao dịch trong game được xử lý bởi trò chơi và kho ứng dụng bạn dùng (như App Store hoặc Google Play).

Nếu chưa nhận được vật phẩm, hãy khởi động lại game và kiểm tra kết nối. Nếu vẫn thiếu, hãy liên hệ với chúng tôi qua Fanpage chính thức hoặc email liên hệ (xem trang Liên hệ), kèm tên game, ID trong game và ngày mua. Không gửi mật khẩu hay đầy đủ thông tin thẻ thanh toán. Yêu cầu hoàn tiền được xử lý theo chính sách của kho ứng dụng nơi bạn thanh toán.'
 WHERE slug = 'in-app-purchase-help';

UPDATE help_articles SET updated_at = '2026-12-22T00:00:00.000Z',
  body_en = 'Contact us through our official Fanpage or contact email (see the Contact page) and name the game. Tell us your device and operating system, the game version, what you were doing, what you expected and what happened instead. A screenshot and the time it happened help us a lot.',
  body_vi = 'Hãy liên hệ với chúng tôi qua Fanpage chính thức hoặc email liên hệ (xem trang Liên hệ) và ghi rõ tên game. Cho chúng tôi biết thiết bị, hệ điều hành, phiên bản game, bạn đang làm gì, kết quả mong đợi và điều thực sự xảy ra. Ảnh chụp màn hình và thời điểm xảy ra lỗi sẽ giúp chúng tôi rất nhiều.'
 WHERE slug = 'report-a-bug';

UPDATE help_articles SET updated_at = '2026-12-22T00:00:00.000Z',
  body_en = 'Try these steps in order:
1. Make sure you have the latest version of the game from the official store or download link.
2. Restart your device.
3. Check that you have enough free storage and a stable connection.
4. Check the News page for maintenance notices.

If the problem continues, contact us through our official Fanpage or contact email (see the Contact page).',
  body_vi = 'Hãy thử lần lượt:
1. Đảm bảo bạn đang dùng phiên bản mới nhất từ cửa hàng hoặc liên kết tải chính thức.
2. Khởi động lại thiết bị.
3. Kiểm tra dung lượng trống và kết nối mạng ổn định.
4. Xem trang Tin tức để biết thông báo bảo trì.

Nếu vẫn gặp sự cố, hãy liên hệ với chúng tôi qua Fanpage chính thức hoặc email liên hệ (xem trang Liên hệ).'
 WHERE slug = 'game-will-not-start';
