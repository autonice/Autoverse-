/* AutoVerse – Offline-Cache. Version erhöhen, wenn Dateien geändert werden. */
const CACHE = 'autoverse-v3.3.0-fahren';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'js/util.js', 'js/data.js', 'js/db.js', 'js/grid.js', 'js/geo.js', 'js/core.js', 'js/economy.js', 'js/business.js', 'js/evolution.js', 'js/weather.js', 'js/ui.js', 'js/views.js', 'js/views2.js', 'js/views3.js', 'js/views4.js', 'js/mapui.js', 'js/world3d.js', 'fahren/shops.js', 'js/drivebook.js', 'js/online.js', 'js/onlineui.js', 'js/views5.js', 'js/drive.js', 'js/app.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
/* Netz zuerst (damit Updates sofort ankommen), bei fehlendem Netz aus dem Cache */
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))));
});
