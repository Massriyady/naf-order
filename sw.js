/*
 * NAF Order — service worker.
 * Menyimpan file aplikasi di komputer agar tetap bisa dibuka tanpa internet.
 * Saat online, file selalu diambil versi terbaru dari server (network-first).
 * Data order TIDAK lewat sini: data diambil langsung dari Firebase (login wajib).
 * Naikkan VERSION setiap kali ada perubahan file supaya cache lama dibersihkan.
 */
var VERSION = '1.1.2';
var CACHE = 'naf-order-' + VERSION;
var RUNTIME = 'naf-order-runtime';
var EXCELJS = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
var SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'app.css',
  'doc.css',
  'config.js',
  'util.js',
  'store.js',
  'cloud.js',
  'docs.js',
  'excel.js',
  'app.js',
  'kop.png',
  'logo-mark.png',
  'favicon.png',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png'
];
// Pustaka dari CDN (versi tetap, aman disimpan lama): ExcelJS dan modul Firebase.
var CDN_ORIGINS = ['https://cdn.jsdelivr.net', 'https://www.gstatic.com'];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches
      .open(CACHE)
      .then(function (cache) {
        return cache
          .addAll(
            SHELL.map(function (u) {
              return new Request(u, { cache: 'reload' });
            })
          )
          .then(function () {
            // Konfigurasi Firebase (firebase-config.txt) ikut disimpan bila ada; tidak wajib.
            return cache.add(new Request('firebase-config.txt', { cache: 'reload' })).catch(function () {
              return null;
            });
          });
      })
      .then(function () {
        // Pustaka Excel ikut disimpan bila internet tersedia (tidak wajib).
        return caches.open(RUNTIME).then(function (cache) {
          return cache.match(EXCELJS).then(function (hit) {
            if (hit) return null;
            return fetch(EXCELJS, { mode: 'cors' })
              .then(function (res) {
                if (res.ok) return cache.put(EXCELJS, res);
                return null;
              })
              .catch(function () {
                return null;
              });
          });
        });
      })
      .then(function () {
        return self.skipWaiting();
      })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches
      .keys()
      .then(function (keys) {
        return Promise.all(
          keys
            .filter(function (k) {
              return k.indexOf('naf-order-') === 0 && k !== CACHE && k !== RUNTIME;
            })
            .map(function (k) {
              return caches.delete(k);
            })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (CDN_ORIGINS.indexOf(url.origin) >= 0 && /\.js$/.test(url.pathname)) {
    event.respondWith(cacheFirst(req));
    return;
  }
  // Server Firebase (googleapis.com dll.) dan origin lain tidak disentuh.
  if (url.origin !== self.location.origin) return;
  event.respondWith(networkFirst(req));
});

function cacheFirst(req) {
  return caches.open(RUNTIME).then(function (cache) {
    return cache.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res.ok) cache.put(req, res.clone());
        return res;
      });
    });
  });
}

function networkFirst(req) {
  return caches.open(CACHE).then(function (cache) {
    var net = fetch(req).then(function (res) {
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    });
    var timeout = new Promise(function (resolve) {
      setTimeout(resolve, 4000, null);
    });
    return Promise.race([
      net.catch(function () {
        return null;
      }),
      timeout
    ]).then(function (res) {
      if (res) return res;
      return cache.match(req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        if (req.mode === 'navigate') {
          return cache.match('index.html').then(function (page) {
            if (page) return page;
            return cache.match('./').then(function (root) {
              return root || net;
            });
          });
        }
        return net;
      });
    });
  });
}
