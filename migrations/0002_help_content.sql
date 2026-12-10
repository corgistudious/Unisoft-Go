-- Official help-center articles describing how this website works (not game-specific claims).
-- Owner may edit or archive them from Admin › Help articles.
INSERT INTO help_articles (slug, category_id, is_faq, title_en, title_vi, body_en, body_vi, status, sort_order, created_at, updated_at) VALUES ('what-is-a-unisoftgo-account', (SELECT id FROM help_categories WHERE slug = 'account'), 1, 'Is my UniSoftGo website account the same as my game account?', 'Tài khoản website UniSoftGo có phải tài khoản game không?', 'No. A UniSoftGo website account is only used on this website — to open support tickets and manage your website security.

Your game accounts, characters, items and in-game currency are managed by each game. Signing in here does not sign you in to any game, and we never ask for your game password.', 'Không. Tài khoản website UniSoftGo chỉ dùng trên website này — để gửi phiếu hỗ trợ và quản lý bảo mật tài khoản website.

Tài khoản game, nhân vật, vật phẩm và tiền tệ trong game do từng trò chơi quản lý. Đăng nhập tại đây không đăng nhập vào trò chơi nào, và chúng tôi không bao giờ hỏi mật khẩu game của bạn.', 'published', 1, '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z');
INSERT INTO help_articles (slug, category_id, is_faq, title_en, title_vi, body_en, body_vi, status, sort_order, created_at, updated_at) VALUES ('what-is-my-uid', (SELECT id FROM help_categories WHERE slug = 'account'), 1, 'What is my UID?', 'UID của tôi là gì?', 'Every website account gets a permanent, randomly assigned UID made of 5 uppercase letters and numbers (for example A7K2P). You can find it on your Account Overview.

Your UID identifies your account when you talk to support. It is not a password and cannot be changed. UIDs are never reused, even after an account is deleted.', 'Mỗi tài khoản website được cấp một UID ngẫu nhiên, cố định gồm 5 ký tự chữ in hoa và số (ví dụ A7K2P). Bạn có thể xem UID tại trang Tổng quan tài khoản.

UID giúp nhận diện tài khoản khi bạn liên hệ hỗ trợ. UID không phải mật khẩu và không thể thay đổi. UID không bao giờ được cấp lại, kể cả khi tài khoản đã bị xóa.', 'published', 2, '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z');
INSERT INTO help_articles (slug, category_id, is_faq, title_en, title_vi, body_en, body_vi, status, sort_order, created_at, updated_at) VALUES ('secondary-security-password', (SELECT id FROM help_categories WHERE slug = 'account'), 1, 'What is the secondary security password?', 'Mật khẩu bảo mật cấp 2 là gì?', 'It is an optional extra password you can set in Security settings. It helps you prove that you own the account if you ever forget your main password.

It must be different from your main password and it cannot be used to sign in. Never send it to anyone — UniSoftGo staff and our Fanpage will never ask for it. You only type it on this website.', 'Đây là mật khẩu bổ sung (không bắt buộc) bạn có thể thiết lập trong mục Bảo mật. Nó giúp chứng minh bạn là chủ tài khoản nếu quên mật khẩu chính.

Mật khẩu cấp 2 phải khác mật khẩu chính và không dùng để đăng nhập. Tuyệt đối không gửi cho bất kỳ ai — nhân viên UniSoftGo và Fanpage sẽ không bao giờ hỏi. Bạn chỉ nhập nó trên website này.', 'published', 3, '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z');
INSERT INTO help_articles (slug, category_id, is_faq, title_en, title_vi, body_en, body_vi, status, sort_order, created_at, updated_at) VALUES ('forgot-password', (SELECT id FROM help_categories WHERE slug = 'account'), 1, 'I forgot my password. What should I do?', 'Tôi quên mật khẩu, phải làm sao?', '1. Open Forgot Password and enter your username.
2. Verify with your secondary security password (recommended) or your account creation date.
3. You will receive a Recovery Request ID. Contact the official UniSoftGo Fanpage and give them that ID.
4. Our staff review the request and may ask for more proof that the account is yours.
5. Once verified, staff send you a one-time recovery code. It is valid for 10 minutes.
6. Enter the code on the Reset Password page and choose a new password. All your other sessions are signed out.

Staff will never ask for any of your passwords.', '1. Mở trang Quên mật khẩu và nhập tên đăng nhập.
2. Xác minh bằng mật khẩu bảo mật cấp 2 (khuyến nghị) hoặc ngày tạo tài khoản.
3. Bạn nhận được Mã yêu cầu khôi phục. Hãy liên hệ Fanpage chính thức của UniSoftGo và cung cấp mã này.
4. Nhân viên sẽ xem xét và có thể yêu cầu thêm bằng chứng tài khoản thuộc về bạn.
5. Sau khi xác minh, nhân viên gửi bạn mã khôi phục dùng một lần, hiệu lực 10 phút.
6. Nhập mã tại trang Đặt lại mật khẩu và chọn mật khẩu mới. Mọi phiên đăng nhập khác sẽ bị đăng xuất.

Nhân viên không bao giờ hỏi mật khẩu của bạn.', 'published', 4, '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z');
INSERT INTO help_articles (slug, category_id, is_faq, title_en, title_vi, body_en, body_vi, status, sort_order, created_at, updated_at) VALUES ('how-to-use-gift-codes', (SELECT id FROM help_categories WHERE slug = 'purchases'), 1, 'How do I use a gift code?', 'Làm thế nào để dùng giftcode?', 'Open Gift Codes, find the code for your game and tap Copy. Then open the game and paste the code in the game''s redeem screen.

Copying a code on this website does not redeem it. Each game decides whether a code is valid, its rewards, how many times it can be used and when it expires. If a code does not work in the game, it may have expired or reached its limit.', 'Mở trang Giftcode, tìm mã của trò chơi bạn chơi và bấm Sao chép. Sau đó mở game và dán mã vào màn hình nhập mã của game.

Sao chép mã trên website không đồng nghĩa với việc đã nhập mã. Mỗi trò chơi quyết định hiệu lực, phần thưởng, số lượt dùng và thời hạn của mã. Nếu mã không dùng được trong game, có thể mã đã hết hạn hoặc hết lượt.', 'published', 5, '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z');
INSERT INTO help_articles (slug, category_id, is_faq, title_en, title_vi, body_en, body_vi, status, sort_order, created_at, updated_at) VALUES ('in-app-purchase-help', (SELECT id FROM help_categories WHERE slug = 'purchases'), 1, 'I have a problem with an in-app purchase', 'Tôi gặp sự cố khi mua hàng trong ứng dụng', 'This website does not sell anything. Purchases inside our games are processed by the game and the app store you used (such as the App Store or Google Play).

If an item did not arrive, first restart the game and check your connection. If it is still missing, open a support ticket with category Purchase / in-app payment, choose the game, add your in-game UID and the purchase date. Do not include passwords or full payment card details. Refund requests are handled under the policy of the store where you paid.', 'Website không bán bất kỳ sản phẩm nào. Giao dịch trong game được xử lý bởi trò chơi và kho ứng dụng bạn dùng (như App Store hoặc Google Play).

Nếu chưa nhận được vật phẩm, hãy khởi động lại game và kiểm tra kết nối. Nếu vẫn thiếu, hãy gửi phiếu hỗ trợ với danh mục Mua hàng / thanh toán trong ứng dụng, chọn trò chơi, ghi UID trong game và ngày mua. Không ghi mật khẩu hay đầy đủ thông tin thẻ thanh toán. Yêu cầu hoàn tiền được xử lý theo chính sách của kho ứng dụng nơi bạn thanh toán.', 'published', 6, '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z');
INSERT INTO help_articles (slug, category_id, is_faq, title_en, title_vi, body_en, body_vi, status, sort_order, created_at, updated_at) VALUES ('report-a-bug', (SELECT id FROM help_categories WHERE slug = 'bugs'), 0, 'How to report a bug', 'Cách báo lỗi', 'Open a support ticket with category Bug report and choose the game. Tell us your device and operating system, the game version, what you were doing, what you expected and what happened instead. Screenshots described in text and the time it happened help us a lot.', 'Gửi phiếu hỗ trợ với danh mục Báo lỗi và chọn trò chơi. Hãy cho chúng tôi biết thiết bị, hệ điều hành, phiên bản game, bạn đang làm gì, kết quả mong đợi và điều thực sự xảy ra. Mô tả ảnh chụp màn hình và thời điểm xảy ra lỗi sẽ giúp chúng tôi rất nhiều.', 'published', 7, '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z');
INSERT INTO help_articles (slug, category_id, is_faq, title_en, title_vi, body_en, body_vi, status, sort_order, created_at, updated_at) VALUES ('game-will-not-start', (SELECT id FROM help_categories WHERE slug = 'technical'), 0, 'The game will not start or keeps crashing', 'Game không khởi động hoặc liên tục bị thoát', 'Try these steps in order:
1. Make sure you have the latest version of the game from the official store or download link.
2. Restart your device.
3. Check that you have enough free storage and a stable connection.
4. Check the News page for maintenance notices.

If the problem continues, open a support ticket with category Technical issue.', 'Hãy thử lần lượt:
1. Đảm bảo bạn đang dùng phiên bản mới nhất từ cửa hàng hoặc liên kết tải chính thức.
2. Khởi động lại thiết bị.
3. Kiểm tra dung lượng trống và kết nối mạng ổn định.
4. Xem trang Tin tức để biết thông báo bảo trì.

Nếu vẫn gặp sự cố, hãy gửi phiếu hỗ trợ với danh mục Sự cố kỹ thuật.', 'published', 8, '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z');
INSERT INTO help_articles (slug, category_id, is_faq, title_en, title_vi, body_en, body_vi, status, sort_order, created_at, updated_at) VALUES ('maintenance-notices', (SELECT id FROM help_categories WHERE slug = 'maintenance'), 0, 'Where can I see maintenance times?', 'Xem lịch bảo trì ở đâu?', 'Scheduled maintenance is announced on the News page under the Maintenance category, and urgent notices may also appear at the top of the homepage. During maintenance the game may be unavailable; please wait until the announced end time.', 'Lịch bảo trì được thông báo tại trang Tin tức, mục Bảo trì; thông báo khẩn có thể hiển thị ở đầu trang chủ. Trong thời gian bảo trì, game có thể tạm ngừng; vui lòng chờ đến thời điểm kết thúc đã thông báo.', 'published', 9, '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z');
