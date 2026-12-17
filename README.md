# Hồng Lĩnh

Mạng xã hội chia sẻ **video và hình ảnh dạng dọc**, giao diện chủ đề Hồng Lĩnh (núi xanh, mặt trời vàng, viền vàng).

## Giao diện
- **Thanh trên:** nút `M15`, tab `Đang Follow` / `Đề xuất`, nút tìm kiếm, logo **Hồng Lĩnh**.
- **Cột phải:** ảnh đại diện + nút follow (+), **Thích**, **Bình luận**, **Lưu**, **Chia sẻ** (có số đếm kiểu `4,5K`), đĩa nhạc xoay.
- **Góc dưới trái:** `@tên tài khoản`, mô tả ♫, thanh tiến trình.
- **Thanh dưới:** `Trang chủ`, `Bạn bè`, nút **+** (đăng bài), `Hộp thư`, `Hồ sơ`.

## Chức năng
- Đăng ký / đăng nhập tài khoản.
- Đăng bài kiểu TikTok: nút **＋ Đăng video** trên Hồ sơ hoặc nút **+** giữa thanh dưới →
  *Quay video* / *Chụp ảnh* (mở camera) / *Tải lên từ thư viện* → soạn bài: mô tả, `#hashtag`, `@nhắc tên`,
  chọn ảnh bìa từ khung hình video, âm thanh, ai được xem (Mọi người / Bạn bè / Chỉ mình tôi), bật/tắt bình luận.
- **Một nút + để đăng mọi thứ**, giống TikTok, với 4 chế độ ở dưới màn hình Tạo:
  - **Trực tiếp**: phát camera + micro theo thời gian thực, người xem bình luận và thả tim trực tiếp,
    người follow nhận thông báo; phiên trực tiếp hiện ở đầu Trang chủ.
  - **Ảnh**: chụp ảnh hoặc chọn từ thư viện.
  - **Video**: quay video hoặc chọn từ thư viện.
  - **Chữ**: viết nội dung trên nền màu (7 mẫu nền).
- **Nhạc nền**: 5 bản nhạc tự soạn (Bình minh Hồng Lĩnh, Sông La êm đềm, Gió núi, Hoa loa kèn, Nhịp quê),
  nghe thử trước khi chọn, hoặc tải nhạc từ máy; nhạc phát khi xem bài (bấm *Bật tiếng*).
- Xóa bài của mình (nút ••• trên bài), tạo tài khoản mới / chuyển tài khoản (nút ☰ trên Hồ sơ).
- Feed cuộn dọc toàn màn hình, video tự phát, chạm để dừng, **chạm 2 lần để thả tim**.
- Bình luận, lưu, chia sẻ liên kết (`/#/p/<id>`), follow.
- Bạn bè (bạn bè, follow bạn, đang follow, gợi ý), Hộp thư (thông báo thích, bình luận, follow...).
- Hồ sơ: ảnh đại diện, tiểu sử, số liệu, lưới bài đăng / đã lưu / đã thích, sửa hồ sơ.
- Tìm kiếm người dùng, video, âm thanh.

## Cài như ứng dụng (PWA)
Mở web trên điện thoại → bấm **📲 Cài ứng dụng Hồng Lĩnh** (trong trang Hồ sơ), hoặc:
- Android/Chrome: menu ⋮ → *Cài đặt ứng dụng*.
- iPhone/Safari: nút Chia sẻ → *Thêm vào MH chính*.

Ứng dụng có icon riêng, mở toàn màn hình như app thật (cần chạy qua HTTPS).

## Hai chế độ chạy
1. **Có máy chủ** (`npm start`): mọi người dùng chung dữ liệu, thấy bài đăng của nhau.
2. **Không máy chủ** (đặt thư mục `public/` lên bất kỳ hosting tĩnh nào, ví dụ GitHub Pages):
   web tự chuyển sang lưu dữ liệu ngay trên trình duyệt (localStorage + IndexedDB). Dùng để xem thử /
   dùng cá nhân; mỗi thiết bị có dữ liệu riêng.

## Chạy
```bash
npm install
npm start          # http://localhost:3000
```
Biến môi trường: `PORT`, `DATA_DIR` (mặc định `./data`), `MAX_UPLOAD_MB` (mặc định 200),
`SEED_PASSWORD` (mật khẩu tài khoản mẫu), `TURN_URL` + `TURN_SECRET` (máy chủ TURN cho phát trực tiếp).

**Thử nhanh miễn phí (có phát trực tiếp):** [Deploy lên Render](https://render.com/deploy?repo=https://github.com/thuanloc/Tanphu) — gói free xóa dữ liệu khi web ngủ, chỉ để thử.

**Đưa lên máy chủ thật:** xem [DEPLOY.md](DEPLOY.md) — cài tự động bằng `deploy/install.sh`.

### Lưu ý về phát trực tiếp
- Cần chạy bản có máy chủ trên địa chỉ **https** (trình duyệt chỉ cho dùng camera trên https).
- Hình được truyền thẳng từ điện thoại người phát tới từng người xem (WebRTC), máy chủ chỉ chuyển tín hiệu.
  Phù hợp khoảng 10–20 người xem cùng lúc; đông hơn cần máy chủ phát lại (SFU) như LiveKit, mediasoup.
- Một số mạng di động / mạng công ty chặn kết nối trực tiếp: khi đó cần khai báo máy chủ TURN (ví dụ coturn).

Lần chạy đầu tạo sẵn tài khoản mẫu **aihand / 123456** với bài đăng mẫu — hãy đổi mật khẩu hoặc xóa khi chạy thật.

## Cấu trúc
```
server.js            API (Express) + lưu dữ liệu data/db.json, file tải lên data/uploads
public/index.html    khung giao diện
public/css/style.css giao diện
public/js/icons.js   bộ icon phong cảnh Hồng Lĩnh (SVG)
public/js/app.js     logic phía trình duyệt
```
