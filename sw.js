const CACHE_NAME = 'pribudget-shell-v12';
const APP_SHELL = [
  './',
  './index.html',
  './login.html',
  './download.html',
  './404.html',
  './manifest.json',
  './favicon.svg',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
  './og-preview.svg',
  './og-preview.jpg',
  './assets/pribudget-icon.svg',
  './assets/upi-qr.svg',
  './assets/fonts/plus-jakarta-sans-latin-400.woff2',
  './assets/fonts/plus-jakarta-sans-latin-500.woff2',
  './assets/fonts/plus-jakarta-sans-latin-600.woff2',
  './assets/fonts/plus-jakarta-sans-latin-700.woff2',
  './src/css/themes.css',
  './src/js/ai.js',
  './src/js/app.js',
  './src/js/access.js',
  './src/js/config.js',
  './src/js/db.js',
  './src/js/download.js',
  './src/js/finance.js',
  './src/js/i18n.js',
  './src/js/legal.js',
  './src/js/login.js',
  './src/js/render.js',
  './src/js/security.js',
  './src/js/state.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => {
        if (!self.registration.active) return self.skipWaiting();
        return undefined;
      })
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  // API routes and Digital Asset Links (/.well-known/) must never be served from or written to cache.
  if (url.pathname.startsWith('/api/') || url.pathname.includes('/api/')) return;
  if (url.pathname.startsWith('/.well-known/') || url.pathname.includes('/.well-known/')) return;
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(
    caches.match(request).then(cached => cached || fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
      }
      return response;
    }).catch(() => caches.match('./index.html')))
  );
});
