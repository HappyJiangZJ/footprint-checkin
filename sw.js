// =============================================================
// Service Worker：静态资源离线缓存（地图瓦片与搜索仍需联网）
// 策略：网络优先 + 缓存兜底——正常联网时总是拿最新文件（适合迭代期），
// 断网时回退到缓存，保证已装机的设备离线可打开
// =============================================================

const CACHE = 'footprint-checkin-v1.0.1';

const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/main.js',
  './js/config.js',
  './js/util.js',
  './js/storage.js',
  './js/map.js',
  './js/views/map.js',
  './js/views/form.js',
  './js/views/list.js',
  './js/views/detail.js',
  './js/views/wishlist.js',
  './js/views/settings.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // 只处理同源 GET；高德脚本 / 瓦片等跨域请求直接放行
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;

  // 统一网络优先：联网拿最新（迭代期改代码刷新即生效），断网回退缓存
  e.respondWith((async () => {
    try {
      const res = await fetch(e.request);
      if (res && res.ok) {
        const clone = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, clone));
      }
      return res;
    } catch (err) {
      const cached = await caches.match(e.request);
      if (cached) return cached;
      if (e.request.mode === 'navigate') return (await caches.match('./index.html'));
      throw err;
    }
  })());
});
