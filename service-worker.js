const CACHE_NAME = 'aurora-static-v17';
const API_PATH = /\/(?:api|auth|functions|rest|rpc|storage)(?:\/|$)/i;
const SETTINGS_ROUTE = 'ajustes(?:/(?:perfil|aparencia|rotina|inicio|areas|dados|privacidade|ajuda|agendas|apoio|conta))?';
const APP_ROUTE = new RegExp(
  `^/(?:inicio|planejar|buscar|financas|habitos|agua|ciclo|config|${SETTINGS_ROUTE}|perfil|pessoal|academia|entrar|criar-conta|esqueci-senha|nova-senha|demonstracao)/?$`,
  'i',
);
const APP_DOCUMENT = new RegExp(
  `^/(?:index\\.html|pages/(?:agua|ajustes|ciclo|financas|habitos|inicio|perfil|planejar)\\.html|terms\\.html|privacy\\.html|guia-mei\\.html|guia-rotina\\.html|excluir-conta\\.html|(?:inicio|planejar|buscar|financas|habitos|agua|ciclo|config|${SETTINGS_ROUTE}|perfil|pessoal|academia|entrar|criar-conta|esqueci-senha|nova-senha|demonstracao)/?)$`,
  'i',
);
const APP_SHELL_ASSET =
  /^\/(?:(?:assets\/.+\.(?:css|m?js|woff2?|ttf|otf))|(?:icons\/.+\.(?:svg|png|jpe?g|webp|ico))|(?:screenshots\/.+\.(?:png|webp))|favicon\.svg)$/i;

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
  if (event.data?.type === 'CACHE_PUBLIC_STYLES') {
    event.waitUntil(
      (async () => {
        const url = new URL(event.data.url, self.location.origin);
        if (
          url.origin !== self.location.origin ||
          !/^\/assets\/[a-zA-Z0-9_-]+\.css$/.test(url.pathname) ||
          url.search ||
          url.hash
        ) {
          throw new Error('A URL dos estilos offline é inválida.');
        }
        const cache = await caches.open(CACHE_NAME);
        if (await cache.match(url.href)) return;
        const response = await fetch(url.href, { priority: 'low' });
        if (!response.ok || response.type !== 'basic')
          throw new Error('Os estilos offline não puderam ser carregados.');
        await cache.put(url.href, response);
      })().catch((error) => {
        console.warn('O Aurora não conseguiu preparar os estilos offline.', error);
      }),
    );
  }
});

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const offlineUrl = new URL('./offline.html', self.registration.scope);
      const response = await fetch(offlineUrl, { cache: 'reload' });
      if (!response.ok || response.type !== 'basic') {
        throw new Error('A página offline não pôde ser armazenada.');
      }
      const cache = await caches.open(CACHE_NAME);
      await cache.put(offlineUrl.href, response);
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter((name) => name.startsWith('aurora-static-') && name !== CACHE_NAME)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || API_PATH.test(url.pathname)) return;
  const isAppNavigation = request.mode === 'navigate' && (url.pathname === '/' || APP_DOCUMENT.test(url.pathname));
  if (url.search && !isAppNavigation) return;

  if (url.pathname === '/loading-appearance.js') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
          const response = await fetch(request, { cache: 'no-cache' });
          if (response.ok && response.type === 'basic') await cache.put(request, response.clone());
          return response;
        } catch (error) {
          const cached = await cache.match(request);
          if (cached) return cached;
          throw error;
        }
      })(),
    );
    return;
  }

  if (APP_SHELL_ASSET.test(url.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        // O CSS antecipado e o link com crossorigin podem enviar Origin diferente.
        const cached =
          (await cache.match(request, url.pathname.endsWith('.css') ? { ignoreVary: true } : undefined)) ||
          (await cache.match(url.href, { ignoreVary: true }));
        if (cached) return cached;

        const response = await fetch(request);
        if (response.ok && response.type === 'basic') {
          await cache.put(request, response.clone());
        }
        return response;
      })(),
    );
    return;
  }

  if (!isAppNavigation) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request, { cache: 'no-cache' });
        if (response.ok && response.type === 'basic' && response.headers.get('Content-Type')?.startsWith('text/html')) {
          if (!url.search) await cache.put(request, response.clone());
          if (APP_ROUTE.test(url.pathname))
            await cache.put(new URL('./app.html', self.registration.scope).href, response.clone());
        }
        return response;
      } catch (networkError) {
        const cached = await cache.match(request);
        if (cached) return cached;
        // Sem internet, qualquer endereço do app abre a mesma página. A inicial e os documentos, só se já foram vistos.
        const fallback =
          APP_ROUTE.test(url.pathname) && (await cache.match(new URL('./app.html', self.registration.scope).href));
        if (fallback) return fallback;
        const offlinePage = await cache.match(new URL('./offline.html', self.registration.scope).href);
        if (offlinePage) return offlinePage;
        throw networkError;
      }
    })(),
  );
});

// Lembretes: mostra o aviso que o servidor mandou e, no toque, abre a tela certa.
self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data?.json() || {};
  } catch {
    message = {};
  }
  event.waitUntil(
    self.registration.showNotification(String(message.title || 'Aurora'), {
      body: String(message.body || 'Você tem um lembrete.'),
      tag: String(message.tag || 'aurora'),
      icon: '/icons/aurora-192.png',
      badge: '/icons/aurora-192.png',
      lang: 'pt-BR',
      data: { url: typeof message.url === 'string' ? message.url : '/inicio' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      let target = new URL(event.notification.data?.url || '/inicio', self.location.origin);
      if (target.origin !== self.location.origin) target = new URL('/inicio', self.location.origin);
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (!open) return self.clients.openWindow(target.href);
      await open.focus();
      // A tela aberta troca de página sozinha, sem recarregar o que a pessoa estava fazendo.
      open.postMessage({ type: 'AURORA_OPEN', url: `${target.pathname}${target.search}` });
      return undefined;
    })(),
  );
});
