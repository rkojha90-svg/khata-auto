const CACHE_NAME = 'khataauto-v69';
const ASSETS = [
  './',
  './index.html',
  './styles.css', './ux.js', './guide.js', './shield.js', './detail.js', './more.js', './human.js', './lang.js', './book.js', './menu.js', './extras.js',
  './i18n.js',
  './parser.js',
  './store.js',
  './supabase-sync.js',
  './charts.js',
  './app.js',
  './manifest.json',
  './icon.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request).catch(() => caches.match('./index.html')))
  );
});
