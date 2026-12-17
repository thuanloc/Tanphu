/* Service worker: cho phép cài Hồng Lĩnh như ứng dụng và mở nhanh khi mạng yếu */
const CACHE = 'honglinh-v3';
const SHELL = [
  './',
  'index.html',
  'css/style.css',
  'js/icons.js',
  'js/local-api.js',
  'js/app.js',
  'assets/sample.jpg',
  'assets/sample.mp4',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'manifest.webmanifest',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // Không can thiệp API, file tải lên, video (Range) và tài nguyên khác domain
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/') ||
      url.pathname.includes('/uploads/') || req.headers.has('range')) return;
  // Ưu tiên mạng, mất mạng thì dùng bản đã lưu
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((r) => r || caches.match('index.html')))
  );
});
