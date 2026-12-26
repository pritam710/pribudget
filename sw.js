const CACHE_NAME = 'pribudget-shell-v14';
const APP_SHELL = [
  './',
  './index.html',
  './login',
  './login.html',
  './download',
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

const NAV_ALIAS_GROUPS = [
  ['./', './index.html'],
  ['./login', './login.html'],
  ['./download', './download.html']
];

async function cleanResponse(response) {
  if (!response || !response.ok) return response;
  if (!response.redirected) return response;
  const body = await response.arrayBuffer();
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers: new Headers(response.headers)
  });
}

function getNavigationFallbackCandidates(requestUrl) {
  const url = new URL(requestUrl);
  const path = url.pathname;
  const candidates = [url.pathname + url.search, url.pathname];
  if (path.endsWith('/index.html')) {
    candidates.push('./', './index.html');
  } else if (path === '/' || path.endsWith('/')) {
    candidates.push('./', './index.html');
  } else if (path.endsWith('/login.html') || path.endsWith('/login')) {
    candidates.push('./login', './login.html');
  } else if (path.endsWith('/download.html') || path.endsWith('/download')) {
    candidates.push('./download', './download.html');
  } else {
    for (const group of NAV_ALIAS_GROUPS) {
      if (group.some(alias => path.endsWith(alias.replace(/^\./, '')))) {
        candidates.push(...group);
      }
    }
  }
  candidates.push('./index.html', './');
  return [...new Set(candidates)];
}

async function matchCleanFromCache(cache, candidates) {
  for (const candidate of candidates) {
    const match = await cache.match(candidate);
    if (match && match.ok) {
      return cleanResponse(match);
    }
  }
  return null;
}

async function precacheShell() {
  const cache = await caches.open(CACHE_NAME);
  await Promise.all(APP_SHELL.map(async entry => {
    try {
      const response = await fetch(entry, { credentials: 'same-origin', cache: 'reload' });
      if (!response || !response.ok) return;
      const cleaned = await cleanResponse(response);
      if (cleaned && cleaned.ok) {
        await cache.put(entry, cleaned);
      }
    } catch {
      // Allow install to succeed cleanly when extensionless Pretty URL aliases
      // do not exist on plain static servers (or when a single optional asset fails).
    }
  }));
}

self.addEventListener('install', event => {
  event.waitUntil(
    precacheShell().then(() => {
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

async function handleNavigationRequest(request) {
  const cache = await caches.open(CACHE_NAME);
  const candidates = getNavigationFallbackCandidates(request.url);
  const cached = await matchCleanFromCache(cache, [request, ...candidates]);
  if (cached) return cached;

  try {
    // Fetch by URL with default redirect:'follow' so Cloudflare 308 redirects
    // resolve to a 200 response that cleanResponse() strips of redirected=true.
    const networkResponse = await fetch(request.url, { credentials: 'same-origin' });
    if (networkResponse && networkResponse.ok) {
      const cleaned = await cleanResponse(networkResponse);
      const copy = cleaned.clone();
      cache.put(request.url, copy).catch(() => {});
      return cleaned;
    }
    const fallback = await matchCleanFromCache(cache, ['./index.html', './']);
    if (fallback) return fallback;
    return networkResponse;
  } catch {
    const fallback = await matchCleanFromCache(cache, candidates);
    if (fallback) return fallback;
    return new Response('Offline', { status: 503, statusText: 'Service Unavailable', headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}

async function handleAssetRequest(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cleanResponse(cached);

  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.ok) {
      const cleaned = await cleanResponse(networkResponse);
      const copy = cleaned.clone();
      cache.put(request, copy).catch(() => {});
      return cleaned;
    }
    return networkResponse;
  } catch {
    const fallback = await matchCleanFromCache(cache, ['./index.html', './']);
    if (fallback) return fallback;
    return new Response('', { status: 504, statusText: 'Gateway Timeout' });
  }
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  // API routes and Digital Asset Links (/.well-known/) must never be served from or written to cache.
  if (url.pathname.startsWith('/api/') || url.pathname.includes('/api/')) return;
  if (url.pathname.startsWith('/.well-known/') || url.pathname.includes('/.well-known/')) return;
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigationRequest(request));
    return;
  }

  event.respondWith(handleAssetRequest(request));
});
