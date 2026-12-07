// Service worker: guarda os arquivos do app em cache para funcionar offline.
// Estratégia "stale-while-revalidate": responde do cache e atualiza em segundo plano.
// Ao mudar arquivos, aumente a versão abaixo para forçar a atualização.
const CACHE = 'appfit-v5';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/app.js',
  './js/db.js',
  './js/ui.js',
  './js/timer.js',
  './js/chart.js',
  './js/history.js',
  './js/settings.js',
  './js/theme.js',
  './js/health.js',
  './js/gym/routines.js',
  './js/gym/session.js',
  './js/run/model.js',
  './js/run/plans.js',
  './js/run/session.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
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
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const network = fetch(req)
        .then((res) => {
          if (res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
