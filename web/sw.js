/* 行迹 · 离线缓存：先把壳装进缓存，之后网络优先、失败回缓存 */
var CACHE = 'xingji-v9-1';
var ASSETS = [
  './',
  'index.html',
  'app.html',
  'privacy.html',
  'terms.html',
  '404.html',
  'manifest.webmanifest',
  'assets/css/fonts.css',
  'assets/css/tokens.css',
  'assets/css/site.css',
  'assets/css/app.css',
  'assets/css/ai.css',
  'assets/css/doc.css',
  'assets/vendor/leaflet.css',
  'assets/js/config.js',
  'assets/js/boot.js',
  'assets/js/data.js',
  'assets/js/engine.js',
  'assets/js/store.js',
  'assets/js/app.js',
  'assets/js/site.js',
  'assets/js/pwa.js',
  'assets/vendor/leaflet.js',
  'assets/img/favicon.svg'
];

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(ASSETS.map(function (u) { return new Request(u, { cache: 'reload' }); }))
      .catch(function () { /* 个别文件缺失不挡住安装 */ });
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // 接口响应不落盘：里面有搜索词、城市、行程摘要
  if (url.pathname.indexOf('/api/') === 0) return;

  e.respondWith(
    fetch(req).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copy); });
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) {
        if (hit) return hit;
        if (req.mode === 'navigate') return caches.match('app.html');
        return new Response('', { status: 504, statusText: 'offline' });
      });
    })
  );
});
