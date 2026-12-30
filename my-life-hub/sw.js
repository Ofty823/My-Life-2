const CACHE_NAME = 'life-hub-v8';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './icon.svg',
  './js/app.js',
  './js/planner.js',
  './js/books.js',
  './js/hevy.js'
];

// v1-v7 always served the cached copy first, so devices could get stuck on an old version.
const STUCK_CACHE = /^life-hub-v[1-7]$/;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  // Cache files one by one: with addAll, a single missing file blocks the whole update.
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(ASSETS.map((asset) => cache.add(asset)))
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const oldKeys = (await caches.keys()).filter((k) => k !== CACHE_NAME);
    await Promise.all(oldKeys.map((k) => caches.delete(k)));
    await self.clients.claim();

    if (oldKeys.some((k) => STUCK_CACHE.test(k))) {
      // Reload open pages once so they leave the old version. Not awaited: the
      // reload needs this worker to finish activating first.
      const pages = await self.clients.matchAll({ type: 'window' });
      pages.forEach((page) => page.navigate(page.url).catch(() => {}));
    }
  })());
});

// Network first, so a new deploy shows up straight away. The cache is the offline fallback.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/.netlify/')
  ) {
    return;
  }

  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok && !response.redirected) {
        const copy = response.clone();
        event.waitUntil(
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {})
        );
      }
      return response;
    } catch (error) {
      const cached = await caches.match(request);
      if (cached) return cached;
      throw error;
    }
  })());
});
