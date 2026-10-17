const CACHE_NAME = 'aurora-static-v1';
const API_PATH = /\/api(?:\/|$)/;

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.search || API_PATH.test(url.pathname)) return;

  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') {
        await caches.open(CACHE_NAME).then((cache) => cache.put(request, response.clone())).catch((error) => {
          console.warn('O Aurora não conseguiu atualizar o cache offline.', error);
        });
      }
      return response;
    } catch (networkError) {
      const cached = await caches.match(request);
      if (cached) return cached;
      if (request.mode === 'navigate') {
        const fallback = await caches.match(new URL('./index.html', self.registration.scope).href);
        if (fallback) return fallback;
      }
      throw networkError;
    }
  })());
});
