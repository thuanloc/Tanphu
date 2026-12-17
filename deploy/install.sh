#!/usr/bin/env bash
# Cài Hồng Lĩnh lên máy chủ Ubuntu 22.04 / 24.04 (hoặc Debian 12).
# Cài: Node.js 20, ứng dụng Hồng Lĩnh (chạy nền bằng systemd), Caddy (tự lấy chứng chỉ HTTPS),
#      coturn (máy chủ TURN cho phát trực tiếp), tường lửa ufw.
#
# Cách dùng (chạy bằng quyền root):
#   bash deploy/install.sh ten-mien-cua-ban.vn email@cua-ban.vn
# Chạy lại lệnh này bất cứ lúc nào để cập nhật; dữ liệu và mật khẩu đã tạo được giữ nguyên.
set -euo pipefail

DOMAIN="${1:-}"
EMAIL="${2:-}"
REPO="${REPO:-https://github.com/thuanloc/Tanphu.git}"
BRANCH="${BRANCH:-claude/friendly-newton-pbutbk}"
APP_DIR=/opt/honglinh
DATA_DIR=/var/lib/honglinh
ENV_FILE=/etc/honglinh.env
APP_USER=honglinh
PORT=3000

say()  { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m[!] %s\033[0m\n' "$*"; }
die()  { printf '\033[1;31m[x] %s\033[0m\n' "$*"; exit 1; }

# Toàn bộ nội dung nằm trong hàm main để bash đọc hết trước khi chạy
# (an toàn khi chính file này được cập nhật trong lúc chạy).
main() {
[ "$(id -u)" -eq 0 ] || die "Hãy chạy bằng quyền root: sudo bash deploy/install.sh $*"
[ -n "$DOMAIN" ] || die "Thiếu tên miền. Ví dụ: bash deploy/install.sh honglinh.vn ban@gmail.com"
[ -n "$EMAIL" ] || die "Thiếu email (dùng để đăng ký chứng chỉ HTTPS miễn phí)."
command -v apt-get >/dev/null || die "Script này dành cho Ubuntu/Debian."

export DEBIAN_FRONTEND=noninteractive

say "1/8 Cài các gói cơ bản"
apt-get update -y
apt-get install -y curl git ca-certificates gnupg ufw openssl debian-keyring debian-archive-keyring apt-transport-https coturn

say "2/8 Cài Node.js 20"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 18 ]; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi
node -v

say "3/8 Cài Caddy (máy chủ web, tự cấp HTTPS)"
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi

say "4/8 Kiểm tra tên miền"
PUBLIC_IP="$(curl -fsS4 --max-time 10 https://api.ipify.org || true)"
DNS_IP="$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}' || true)"
echo "IP máy chủ: ${PUBLIC_IP:-không rõ} · Tên miền $DOMAIN đang trỏ tới: ${DNS_IP:-chưa có}"
if [ -n "$PUBLIC_IP" ] && [ "$DNS_IP" != "$PUBLIC_IP" ]; then
  warn "Tên miền chưa trỏ về máy chủ này. Hãy tạo bản ghi A: $DOMAIN -> $PUBLIC_IP"
  warn "HTTPS sẽ tự hoạt động sau khi bản ghi có hiệu lực (thường 5-30 phút)."
fi

say "5/8 Tải mã nguồn và cài thư viện"
id "$APP_USER" >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin "$APP_USER"
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" fetch --depth 1 origin "$BRANCH"
  git -C "$APP_DIR" reset --hard FETCH_HEAD
else
  git clone --depth 1 -b "$BRANCH" "$REPO" "$APP_DIR"
fi
(cd "$APP_DIR" && npm ci --omit=dev --no-audit --no-fund)
mkdir -p "$DATA_DIR"
chown -R "$APP_USER:$APP_USER" "$APP_DIR" "$DATA_DIR"
chmod 750 "$DATA_DIR"

say "6/8 Tạo cấu hình (chỉ tạo lần đầu)"
if [ ! -f "$ENV_FILE" ]; then
  cat > "$ENV_FILE" <<EOF
PORT=$PORT
DATA_DIR=$DATA_DIR
MAX_UPLOAD_MB=200
SEED_PASSWORD=$(openssl rand -hex 6)
TURN_URL=turn:$DOMAIN:3478?transport=udp,turn:$DOMAIN:3478?transport=tcp
TURN_SECRET=$(openssl rand -hex 24)
EOF
fi
chmod 600 "$ENV_FILE"
# shellcheck disable=SC1090
. "$ENV_FILE"

cat > /etc/systemd/system/honglinh.service <<EOF
[Unit]
Description=Hong Linh web
After=network-online.target
Wants=network-online.target

[Service]
User=$APP_USER
Group=$APP_USER
WorkingDirectory=$APP_DIR
EnvironmentFile=$ENV_FILE
ExecStart=$(command -v node) server.js
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=full
ProtectHome=true
PrivateTmp=true
ReadWritePaths=$DATA_DIR

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/caddy/Caddyfile <<EOF
{
	email $EMAIL
}

$DOMAIN {
	request_body {
		max_size 210MB
	}
	reverse_proxy 127.0.0.1:$PORT
}
EOF

say "7/8 Cấu hình máy chủ TURN (coturn) cho phát trực tiếp"
EXTERNAL=""
if [ -n "$PUBLIC_IP" ] && ! grep -qx "$PUBLIC_IP" <<< "$(hostname -I | tr ' ' '\n')"; then
  # Máy chủ nằm sau NAT (AWS, Google Cloud...): khai báo IP công khai / IP nội bộ
  EXTERNAL="external-ip=$PUBLIC_IP/$(hostname -I | awk '{print $1}')"
fi
cat > /etc/turnserver.conf <<EOF
listening-port=3478
fingerprint
use-auth-secret
static-auth-secret=$TURN_SECRET
realm=$DOMAIN
min-port=49152
max-port=65535
total-quota=200
stale-nonce=600
no-multicast-peers
no-cli
no-tlsv1
no-tlsv1_1
$EXTERNAL
denied-peer-ip=0.0.0.0-0.255.255.255
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=100.64.0.0-100.127.255.255
denied-peer-ip=127.0.0.0-127.255.255.255
denied-peer-ip=169.254.0.0-169.254.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
denied-peer-ip=192.168.0.0-192.168.255.255
EOF
[ -f /etc/default/coturn ] && sed -i 's/^#\?TURNSERVER_ENABLED=.*/TURNSERVER_ENABLED=1/' /etc/default/coturn

say "8/8 Mở cổng tường lửa và khởi động dịch vụ"
if [ "${SKIP_FIREWALL:-0}" != "1" ]; then
  SSH_PORT="$(ss -tlnp 2>/dev/null | awk '/sshd/ {split($4,a,":"); print a[length(a)]; exit}')"
  ufw allow "${SSH_PORT:-22}/tcp" >/dev/null
  ufw allow 80/tcp >/dev/null
  ufw allow 443/tcp >/dev/null
  ufw allow 443/udp >/dev/null
  ufw allow 3478/tcp >/dev/null
  ufw allow 3478/udp >/dev/null
  ufw allow 49152:65535/udp >/dev/null
  ufw --force enable >/dev/null
  ufw status | sed 's/^/   /'
fi
systemctl daemon-reload
systemctl enable honglinh caddy coturn >/dev/null 2>&1
systemctl restart honglinh coturn caddy

sleep 3
if curl -fsS "http://127.0.0.1:$PORT/api/config" >/dev/null; then
  say "XONG! Hồng Lĩnh đang chạy."
else
  warn "Ứng dụng chưa phản hồi. Xem lỗi: journalctl -u honglinh -n 50"
fi
cat <<EOF

  Địa chỉ web:           https://$DOMAIN
  Tài khoản mẫu:         aihand / $SEED_PASSWORD   (hãy đổi tên hiển thị, hoặc tạo tài khoản riêng)
  Dữ liệu & file tải lên: $DATA_DIR
  Cấu hình:              $ENV_FILE

  Lệnh hữu ích:
    Xem nhật ký:   journalctl -u honglinh -f
    Khởi động lại: systemctl restart honglinh
    Cập nhật code: bash $APP_DIR/deploy/install.sh $DOMAIN $EMAIL
    Sao lưu:       tar czf ~/honglinh-backup-\$(date +%F).tgz $DATA_DIR

EOF
}

main "$@"
