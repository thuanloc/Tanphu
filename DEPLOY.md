# Đưa Hồng Lĩnh lên máy chủ thật (có phát trực tiếp)

Sau khi làm xong, web chạy tại `https://ten-mien-cua-ban`. Mọi người dùng chung dữ liệu, đăng và xem
bài của nhau, và phát trực tiếp được. Thời gian làm khoảng 30 phút, phần lớn là chờ tên miền có hiệu lực.

## Cần chuẩn bị

| Thứ cần có | Gợi ý |
|---|---|
| **Máy chủ ảo (VPS)** chạy **Ubuntu 22.04 hoặc 24.04** | Ít nhất 1 CPU, 2 GB RAM, 40 GB ổ cứng. Nhà cung cấp trong nước: Viettel IDC, VNPT, BizFly Cloud, FPT Cloud… hoặc quốc tế có máy ở Singapore: Vultr, DigitalOcean, Linode. Chọn máy có **IP công khai riêng**. |
| **Tên miền** | Mua ở Mắt Bão, PA Vietnam, Tenten, Nhân Hòa… (ví dụ `honglinh.vn`). Có thể dùng tên miền con như `app.honglinh.vn`. |
| **Email** | Dùng để đăng ký chứng chỉ HTTPS miễn phí (Let's Encrypt). |

> Vì sao bắt buộc **https**: điện thoại chỉ cho web dùng camera và micro, và chỉ cho cài web như ứng dụng,
> khi web chạy trên https. Script bên dưới tự xin chứng chỉ https miễn phí, không cần làm gì thêm.

## Bước 1 – Trỏ tên miền về máy chủ

Vào trang quản lý tên miền (DNS), tạo **bản ghi A**:

| Loại | Tên | Giá trị |
|---|---|---|
| A | `@` (hoặc `app` nếu dùng `app.honglinh.vn`) | **địa chỉ IP của VPS** |

Chờ 5 đến 30 phút để bản ghi có hiệu lực. Kiểm tra bằng lệnh `ping honglinh.vn`: lệnh phải trả về đúng IP của VPS.

## Bước 2 – Mở cổng ở trang quản lý VPS (nếu nhà cung cấp có tường lửa riêng)

Một số nhà cung cấp (AWS, Google Cloud, BizFly, Vultr Firewall…) có **tường lửa riêng ngoài máy chủ**.
Nếu có, hãy mở các cổng sau:

| Cổng | Giao thức | Dùng cho |
|---|---|---|
| 22 | TCP | Đăng nhập SSH |
| 80, 443 | TCP | Web (http, https) |
| 443 | UDP | Web (HTTP/3, không bắt buộc) |
| 3478 | TCP và UDP | Máy chủ TURN cho phát trực tiếp |
| 49152–65535 | UDP | Đường truyền hình trực tiếp qua TURN |

Tường lửa **bên trong** máy chủ (ufw) sẽ được script tự cấu hình.

## Bước 3 – Cài đặt (chỉ 3 lệnh)

Đăng nhập vào VPS. Trên Windows dùng PowerShell, trên Mac dùng Terminal:

```bash
ssh root@IP-CUA-VPS
```

Rồi chạy lần lượt:

```bash
apt-get update && apt-get install -y git
git clone -b claude/friendly-newton-pbutbk https://github.com/thuanloc/Tanphu.git /opt/honglinh
bash /opt/honglinh/deploy/install.sh honglinh.vn email-cua-ban@gmail.com
```

(Thay `honglinh.vn` và email bằng của bạn. Nếu đăng nhập bằng tài khoản thường thì thêm `sudo` trước lệnh `bash`.)

Script tự làm các việc sau:
1. Cài Node.js 20, **Caddy** (máy chủ web, tự lấy và gia hạn chứng chỉ https) và **coturn** (máy chủ TURN).
2. Tải mã nguồn vào `/opt/honglinh` và chạy ứng dụng nền bằng systemd, tự khởi động lại khi lỗi hoặc khi máy chủ khởi động lại.
3. Tạo mật khẩu ngẫu nhiên cho tài khoản mẫu `aihand` và khóa bí mật cho TURN. Các giá trị này lưu ở `/etc/honglinh.env`.
4. Cấu hình coturn dùng **mật khẩu tạm thời 12 giờ**, nên người lạ không lấy được để dùng ké máy chủ.
5. Bật tường lửa ufw và mở đúng các cổng cần dùng.

Khi chạy xong, script in ra địa chỉ web và **mật khẩu tài khoản `aihand`**. Hãy lưu mật khẩu này lại.

## Bước 4 – Dùng thử

1. Mở `https://honglinh.vn` trên điện thoại.
2. Vào **Hồ sơ**, bấm **Đăng ký** để tạo tài khoản của bạn.
3. Bấm **+**, chọn tab **Trực tiếp**, cho phép camera và micro, rồi bấm **Phát trực tiếp**.
4. Trên một điện thoại khác, tốt nhất là dùng **4G** để thử mạng khác nhau, mở web. Phiên trực tiếp sẽ hiện ở đầu Trang chủ.
5. Cài như ứng dụng:
   - Android: bấm menu ⋮, chọn **Cài đặt ứng dụng**.
   - iPhone: mở bằng Safari, bấm **Chia sẻ**, chọn **Thêm vào MH chính**.

## Cập nhật, sao lưu, xem lỗi

```bash
# Cập nhật phiên bản mới (giữ nguyên dữ liệu)
bash /opt/honglinh/deploy/install.sh honglinh.vn email-cua-ban@gmail.com

# Xem nhật ký ứng dụng
journalctl -u honglinh -f

# Khởi động lại
systemctl restart honglinh

# Sao lưu dữ liệu (tài khoản, bài đăng, video)
tar czf ~/honglinh-backup-$(date +%F).tgz /var/lib/honglinh
```

Nên sao lưu định kỳ và tải bản sao lưu về máy khác (ví dụ bằng `scp`).

## Xử lý sự cố

| Hiện tượng | Cách xử lý |
|---|---|
| Web không mở được, báo lỗi chứng chỉ | Tên miền chưa trỏ đúng IP hoặc chưa có hiệu lực. Kiểm tra lại Bước 1, sau đó chạy `systemctl restart caddy`. Xem lỗi bằng `journalctl -u caddy -n 50`. |
| Tab **Trực tiếp** báo không mở được camera | Hãy mở web bằng **https** (không dùng http), rồi cho phép quyền camera trong cài đặt trình duyệt. |
| Người xem thấy "Đang kết nối..." mãi hoặc "Không kết nối được hình ảnh" | Thường do cổng **3478** và **49152–65535/UDP** chưa mở ở tường lửa của nhà cung cấp (Bước 2). Xem lỗi bằng `journalctl -u coturn -n 50`. |
| Đăng video lớn bị lỗi | Giới hạn mặc định là 200 MB. Sửa `MAX_UPLOAD_MB` trong `/etc/honglinh.env` và sửa `max_size` trong `/etc/caddy/Caddyfile`, rồi chạy `systemctl restart honglinh caddy`. |
| Hết dung lượng ổ cứng | Video được lưu ở `/var/lib/honglinh/uploads`. Hãy nâng ổ cứng của VPS, hoặc xóa bớt bài cũ. |

## Giới hạn hiện tại và hướng nâng cấp

- **Số người xem trực tiếp:** hình đi thẳng từ điện thoại người phát tới **từng** người xem,
  nên phù hợp khoảng **10 đến 20 người xem cùng lúc**. Mạng tải lên của người phát là giới hạn chính.
  Muốn hàng trăm người xem trở lên, cần thêm máy chủ phát lại (SFU) như **LiveKit** hoặc **mediasoup**.
- **Lưu trữ:** dữ liệu nằm trong một file JSON và thư mục `uploads` trên VPS, phù hợp cộng đồng vài nghìn người.
  Muốn lớn hơn nữa, nên chuyển sang cơ sở dữ liệu thật (PostgreSQL) và lưu video ở dịch vụ lưu trữ riêng (S3, R2…).
