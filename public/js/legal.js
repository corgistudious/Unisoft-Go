// About / Contact / legal page copy. DRAFTS for Owner & counsel review — no registered company details are invented here.
// Address, email and Fanpage are rendered from Owner-configured Site Settings only.
const UPDATED = '2026-12-10';

export const LEGAL = {
  about: {
    en: {
      title: 'About UniSoftGo',
      intro: 'UniSoftGo is a video game publisher based in the United States 🇺🇸. This website is our official home for game information, announcements, events, gift codes and player support.',
      sections: [
        ['What we do', 'We publish and operate games under the UniSoftGo brand and keep players informed with official news, patch notes, maintenance notices and community events.'],
        ['This website', 'The UniSoftGo website account is a website-only account. It lets you open support tickets and manage your website security settings. It is separate from your in-game accounts, which remain managed by each game.', 'We do not sell anything on this website, and we never ask for your game password.'],
        ['Gift codes', 'Gift codes shown on this site are created inside each game by its own team. We publish shared codes here so you can copy them and redeem them in the matching game.'],
      ],
    },
    vi: {
      title: 'Về UniSoftGo',
      intro: 'UniSoftGo là nhà phát hành trò chơi điện tử có trụ sở tại Hoa Kỳ 🇺🇸. Đây là trang chính thức để cập nhật thông tin trò chơi, thông báo, sự kiện, giftcode và hỗ trợ người chơi.',
      sections: [
        ['Chúng tôi làm gì', 'Chúng tôi phát hành và vận hành các trò chơi mang thương hiệu UniSoftGo, đồng thời cập nhật tin tức chính thức, ghi chú bản vá, thông báo bảo trì và sự kiện cộng đồng.'],
        ['Về website này', 'Tài khoản website UniSoftGo chỉ dùng trên website: gửi yêu cầu hỗ trợ và quản lý bảo mật tài khoản website. Tài khoản này tách biệt với tài khoản trong game; tài khoản game vẫn do từng trò chơi quản lý.', 'Website không bán bất kỳ sản phẩm nào và chúng tôi không bao giờ hỏi mật khẩu game của bạn.'],
        ['Giftcode', 'Giftcode trên website được tạo bên trong từng trò chơi bởi đội ngũ vận hành game. Chúng tôi đăng các mã dùng chung để bạn sao chép và nhập trong đúng trò chơi.'],
      ],
    },
  },
  contact: {
    en: {
      title: 'Contact',
      intro: 'The fastest way to reach us is a support ticket from your website account. For password recovery, follow the Forgot Password steps and contact our official Fanpage with your Recovery Request ID.',
      sections: [
        ['Stay safe', 'UniSoftGo staff will never ask for your website password, your secondary security password or your in-game password. Only trust links shown on this website.'],
      ],
    },
    vi: {
      title: 'Liên hệ',
      intro: 'Cách nhanh nhất để liên hệ là gửi phiếu hỗ trợ từ tài khoản website. Nếu quên mật khẩu, hãy làm theo các bước Quên mật khẩu và liên hệ Fanpage chính thức kèm Mã yêu cầu khôi phục.',
      sections: [
        ['Giữ an toàn', 'Nhân viên UniSoftGo không bao giờ hỏi mật khẩu website, mật khẩu bảo mật cấp 2 hoặc mật khẩu game của bạn. Chỉ tin tưởng các liên kết hiển thị trên website này.'],
      ],
    },
  },
  privacy: {
    en: {
      title: 'Privacy Policy', draft: true, updated: UPDATED,
      intro: 'This policy explains what the UniSoftGo website collects and how it is used.',
      sections: [
        ['Information we collect', 'Account data you provide: display name, username and passwords (stored only as salted one-way hashes). We do not require an email address.', 'Support data: the tickets and messages you send us, and an optional in-game UID if you choose to provide one.', 'Security data: session records, sign-in events, a hashed (non-reversible) network identifier used for abuse prevention, and an audit trail of staff actions.'],
        ['How we use it', 'To operate your website account, keep it secure, answer support requests, prevent abuse, and comply with legal obligations. We do not sell personal information.'],
        ['Cookies', 'We use one strictly necessary, HttpOnly session cookie to keep you signed in. Your language and theme preferences are saved in your browser’s local storage.'],
        ['Service providers', 'The website is hosted on Cloudflare. Data is stored in Cloudflare D1.'],
        ['Retention', 'Account data is kept while your account exists. Deleted accounts are removed, except a non-identifying record of the five-character UID so it is never reissued, and records we must keep for security or legal reasons.'],
        ['Your choices', 'You can update your display name, change passwords, sign out other sessions and request deletion from Account Settings. See the Data Deletion page for details.'],
        ['Children', 'This website is not directed to children under 13 and we do not knowingly collect their personal information.'],
        ['Contact', 'Questions about privacy can be sent through a support ticket or the contact options on the Contact page.'],
      ],
    },
    vi: {
      title: 'Chính sách bảo mật', draft: true, updated: UPDATED,
      intro: 'Chính sách này giải thích website UniSoftGo thu thập thông tin gì và sử dụng như thế nào.',
      sections: [
        ['Thông tin thu thập', 'Dữ liệu tài khoản bạn cung cấp: tên hiển thị, tên đăng nhập và mật khẩu (chỉ lưu dạng băm một chiều có muối). Không bắt buộc email.', 'Dữ liệu hỗ trợ: phiếu hỗ trợ, tin nhắn và UID trong game (không bắt buộc).', 'Dữ liệu bảo mật: phiên đăng nhập, sự kiện đăng nhập, định danh mạng đã băm (không thể đảo ngược) để chống lạm dụng và nhật ký thao tác của nhân viên.'],
        ['Mục đích sử dụng', 'Vận hành và bảo vệ tài khoản website, trả lời yêu cầu hỗ trợ, chống lạm dụng và tuân thủ pháp luật. Chúng tôi không bán thông tin cá nhân.'],
        ['Cookie', 'Chúng tôi dùng một cookie phiên HttpOnly thiết yếu để duy trì đăng nhập. Ngôn ngữ và giao diện sáng/tối được lưu trong bộ nhớ trình duyệt.'],
        ['Nhà cung cấp dịch vụ', 'Website được lưu trữ trên Cloudflare; dữ liệu nằm trong Cloudflare D1.'],
        ['Thời gian lưu trữ', 'Dữ liệu được giữ khi tài khoản còn tồn tại. Khi xóa tài khoản, dữ liệu bị xóa, trừ bản ghi UID 5 ký tự (không định danh) để UID không bao giờ bị cấp lại, và dữ liệu cần giữ vì lý do bảo mật hoặc pháp lý.'],
        ['Lựa chọn của bạn', 'Bạn có thể đổi tên hiển thị, đổi mật khẩu, đăng xuất thiết bị khác và yêu cầu xóa tài khoản trong Cài đặt tài khoản.'],
        ['Trẻ em', 'Website không hướng tới trẻ em dưới 13 tuổi và không cố ý thu thập thông tin của trẻ em.'],
        ['Liên hệ', 'Câu hỏi về quyền riêng tư có thể gửi qua phiếu hỗ trợ hoặc các kênh trên trang Liên hệ.'],
      ],
    },
  },
  terms: {
    en: {
      title: 'Terms of Service', draft: true, updated: UPDATED,
      intro: 'By creating a UniSoftGo website account or using this website you agree to these terms.',
      sections: [
        ['Website accounts', 'A UniSoftGo website account is for this website only. It is not a game account and cannot be used to sign in to any game. Keep your passwords private; you are responsible for activity on your account.'],
        ['Acceptable use', 'Do not attempt to break security, abuse support channels, impersonate staff, harass others or submit unlawful content. We may suspend accounts that violate these terms.'],
        ['Gift codes', 'Gift codes are created and controlled by each game. Copying a code on this website does not redeem it. Availability, rewards, limits and expiry are decided by the game and may change; expiry dates shown here are as reported by the game team.'],
        ['Content', 'Game information, news and events are provided for information. We try to keep them accurate but they may change.'],
        ['No purchases', 'This website does not sell items, currency or top-ups. In-game purchases are handled by the respective game and platform store.'],
        ['Changes', 'We may update these terms. Material changes will be announced on this website.'],
      ],
    },
    vi: {
      title: 'Điều khoản sử dụng', draft: true, updated: UPDATED,
      intro: 'Khi tạo tài khoản website UniSoftGo hoặc sử dụng website, bạn đồng ý với các điều khoản sau.',
      sections: [
        ['Tài khoản website', 'Tài khoản website UniSoftGo chỉ dùng trên website này, không phải tài khoản game và không dùng để đăng nhập trò chơi. Hãy giữ bí mật mật khẩu; bạn chịu trách nhiệm về hoạt động trên tài khoản của mình.'],
        ['Sử dụng hợp lệ', 'Không phá hoại bảo mật, lạm dụng kênh hỗ trợ, giả mạo nhân viên, quấy rối người khác hoặc gửi nội dung vi phạm pháp luật. Chúng tôi có thể khóa tài khoản vi phạm.'],
        ['Giftcode', 'Giftcode do từng trò chơi tạo và kiểm soát. Sao chép mã trên website không đồng nghĩa với việc đã nhập mã. Phần thưởng, giới hạn và hạn sử dụng do trò chơi quyết định; ngày hết hạn hiển thị là thông tin do đội ngũ game cung cấp.'],
        ['Nội dung', 'Thông tin trò chơi, tin tức và sự kiện mang tính tham khảo và có thể thay đổi.'],
        ['Không mua bán', 'Website không bán vật phẩm, tiền tệ hay gói nạp. Giao dịch trong game do trò chơi và kho ứng dụng xử lý.'],
        ['Thay đổi', 'Điều khoản có thể được cập nhật; thay đổi quan trọng sẽ được thông báo trên website.'],
      ],
    },
  },
  'data-deletion': {
    en: {
      title: 'Data Deletion & Privacy Requests', draft: true, updated: UPDATED,
      intro: 'You can ask us to delete your UniSoftGo website account and its data.',
      sections: [
        ['How to request deletion', 'Sign in, open Account Settings and choose “Request account deletion”. You will be asked to confirm your password. Our team processes requests and permanently deletes the account.', 'If you cannot sign in, open a password recovery request first, or contact us through the channels on the Contact page.'],
        ['What is deleted', 'Your profile, passwords, sessions, secondary security password, support tickets and messages.'],
        ['What is kept', 'A non-identifying record that your five-character UID was used, so it is never assigned to anyone else, and minimal security or audit records where required.'],
        ['Game data', 'This website does not hold your in-game data. To delete game account data, use the option provided inside the game or contact that game’s support.'],
      ],
    },
    vi: {
      title: 'Xóa dữ liệu & yêu cầu quyền riêng tư', draft: true, updated: UPDATED,
      intro: 'Bạn có thể yêu cầu xóa tài khoản website UniSoftGo và dữ liệu liên quan.',
      sections: [
        ['Cách yêu cầu', 'Đăng nhập, mở Cài đặt tài khoản và chọn “Yêu cầu xóa tài khoản”, sau đó xác nhận mật khẩu. Đội ngũ của chúng tôi sẽ xử lý và xóa vĩnh viễn tài khoản.', 'Nếu không đăng nhập được, hãy tạo yêu cầu khôi phục mật khẩu trước hoặc liên hệ qua trang Liên hệ.'],
        ['Dữ liệu bị xóa', 'Hồ sơ, mật khẩu, phiên đăng nhập, mật khẩu cấp 2, phiếu hỗ trợ và tin nhắn.'],
        ['Dữ liệu được giữ', 'Bản ghi không định danh cho biết UID 5 ký tự đã được dùng (để không cấp lại cho người khác) và các nhật ký bảo mật tối thiểu khi cần thiết.'],
        ['Dữ liệu game', 'Website không lưu dữ liệu trong game. Để xóa dữ liệu tài khoản game, hãy dùng chức năng trong game hoặc liên hệ bộ phận hỗ trợ của trò chơi đó.'],
      ],
    },
  },
};
