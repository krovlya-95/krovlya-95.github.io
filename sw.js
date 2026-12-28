/* Service worker: приложение работает без интернета после первого открытия. */
var CACHE = 'krovlya95-32-ioshint';
var FONT_CACHE = 'krovlya95-fonts';
var ASSETS = ['./', './index.html', './manifest.webmanifest', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE && k !== FONT_CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);

  // шрифты Google: из кэша, иначе сеть и сохранить
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONT_CACHE).then(function (c) {
      return c.match(req).then(function (hit) {
        return hit || fetch(req).then(function (res) { c.put(req, res.clone()); return res; });
      });
    }));
    return;
  }
  if (url.origin !== self.location.origin) return;

  // проверка обновления со страницы: только сеть, мимо кэша
  if (url.searchParams.has('fresh')) return;

  // страница приложения: сначала сеть (всегда последняя версия); без сети или при медленной сети (>4 с) — из кэша.
  // Скачанная новая версия сохраняется в кэш даже если ответили из кэша (waitUntil) — при следующем открытии будет новая.
  if (req.mode === 'navigate') {
    var saved = null;
    var net = fetch(req, { cache: 'no-store' }).then(function (res) {
      if (res && res.ok) { var cl = res.clone(); saved = caches.open(CACHE).then(function (c) { return c.put('./index.html', cl); }); }
      return res;
    });
    e.waitUntil(net.then(function () { return saved; }).catch(function () { }));
    var cached = function () { return caches.open(CACHE).then(function (c) { return c.match('./index.html'); }); };
    var slow = new Promise(function (ok) { setTimeout(ok, 4000); }).then(function () { return cached().then(function (hit) { return hit || net; }); });
    e.respondWith(Promise.race([net.catch(function () { return cached(); }), slow]));
    return;
  }

  // свои файлы: сразу из кэша, в фоне обновляем
  var key = req;
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(key, { ignoreSearch: true }).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res && res.ok && req.mode !== 'navigate') c.put(req, res.clone());
        return res;
      }).catch(function () { return hit; });
      return hit || net;
    });
  }));
});
