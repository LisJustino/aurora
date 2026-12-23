import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { buildVersion, stampServiceWorker } from '../scripts/service-worker-version.mjs';

const source = await readFile(new URL('../service-worker.js', import.meta.url), 'utf8');
const handlers = new Map();
const stored = new Map();
let skipWaitingCalls = 0;
let appearanceOffline = false;
let lastMatchOptions;
const cache = {
  match: async (request, options) => {
    lastMatchOptions = options;
    return stored.get(typeof request === 'string' ? request : request.url);
  },
  put: async (request, response) => stored.set(typeof request === 'string' ? request : request.url, response),
};
const self = {
  location: { origin: 'https://aurora.test' },
  registration: { scope: 'https://aurora.test/' },
  clients: { claim: async () => {} },
  addEventListener: (type, handler) => handlers.set(type, handler),
  skipWaiting: async () => { skipWaitingCalls += 1; },
};
const fetchCalls = [];
const workerWarnings = [];
const htmlResponse = {
  ok: true,
  type: 'basic',
  headers: { get: () => 'text/html; charset=utf-8' },
  clone() { return this; },
};
const assetResponse = {
  ok: true,
  type: 'basic',
  headers: { get: () => 'application/javascript' },
  clone() { return this; },
};
const offlineResponse = {
  ok: true,
  type: 'basic',
  headers: { get: () => 'text/html; charset=utf-8' },
  clone() { return this; },
};

runInNewContext(source, {
  self,
  URL,
  Promise,
  caches: { keys: async () => [], open: async () => cache, match: cache.match },
  fetch: async (request, options) => {
    fetchCalls.push({ request, options });
    const requestUrl = typeof request === 'string'
      ? request
      : request instanceof URL
        ? request.href
        : request.url;
    const pathname = new URL(requestUrl).pathname;
    if (pathname === '/offline.html') return offlineResponse;
    if (pathname === '/loading-appearance.js' && appearanceOffline) throw new Error('offline');
    if (pathname === '/pages/inicio.html' || pathname === '/config' || pathname === '/ajustes/dados') {
      throw new Error('offline');
    }
    return pathname.endsWith('.html')
      || pathname === '/'
      ? htmlResponse
      : assetResponse;
  },
  console: { ...console, warn: (...args) => workerWarnings.push(args) },
});

assert.equal(handlers.has('install'), true, 'the offline fallback should be cached during install');
let installPromise;
handlers.get('install')({ waitUntil: (promise) => { installPromise = promise; } });
await installPromise;
assert.equal(stored.get('https://aurora.test/offline.html'), offlineResponse, 'the branded offline page should be available offline');
let waitUntilPromise;
handlers.get('message')({
  data: { type: 'OTHER' },
  waitUntil: (promise) => { waitUntilPromise = promise; },
});
assert.equal(skipWaitingCalls, 0);
handlers.get('message')({
  data: { type: 'SKIP_WAITING' },
  waitUntil: (promise) => { waitUntilPromise = promise; },
});
await waitUntilPromise;
assert.equal(skipWaitingCalls, 1, 'only the explicit message should activate the waiting worker');

handlers.get('message')({
  data: { type: 'CACHE_PUBLIC_STYLES', url: '/assets/main-abc123.css' },
  waitUntil: (promise) => { waitUntilPromise = promise; },
});
await waitUntilPromise;
assert.equal(stored.get('https://aurora.test/assets/main-abc123.css'), assetResponse, 'demo styles should be cached for offline use');
const fetchCountAfterStyleWarm = fetchCalls.length;
handlers.get('message')({
  data: { type: 'CACHE_PUBLIC_STYLES', url: '/assets/main-abc123.css' },
  waitUntil: (promise) => { waitUntilPromise = promise; },
});
await waitUntilPromise;
assert.equal(fetchCalls.length, fetchCountAfterStyleWarm, 'already cached styles should not be fetched again');
handlers.get('message')({
  data: { type: 'CACHE_PUBLIC_STYLES', url: 'https://other.example/assets/main.css' },
  waitUntil: (promise) => { waitUntilPromise = promise; },
});
await waitUntilPromise;
assert.equal(fetchCalls.length, fetchCountAfterStyleWarm, 'cross-origin styles must not be cached');
assert.equal(workerWarnings.length, 1, 'invalid offline style requests should be reported');

const dispatchFetch = async (request) => {
  let responsePromise;
  handlers.get('fetch')({
    request,
    respondWith: (promise) => { responsePromise = promise; },
  });
  return responsePromise;
};
const request = (path, mode = 'cors') => ({
  method: 'GET',
  url: `https://aurora.test${path}`,
  mode,
});

assert.equal(await dispatchFetch(request('/api/account')), undefined, 'API responses must remain outside the cache');
assert.equal(await dispatchFetch(request('/rest/v1/tasks')), undefined, 'Supabase REST responses must remain outside the cache');
assert.equal(await dispatchFetch(request('/assets/app-abc12345.js?session=private')), undefined, 'query-string requests must not be cached');
assert.equal(await dispatchFetch(request('/service-worker.js')), undefined, 'the worker script must be revalidated by the browser');
assert.equal(await dispatchFetch(request('/manifest.webmanifest')), undefined, 'the manifest must not be cached by the worker');

const assetRequest = request('/assets/app-abc12345.js');
assert.equal(await dispatchFetch(assetRequest), assetResponse);
const fetchCountAfterAssetMiss = fetchCalls.length;
assert.equal(await dispatchFetch(assetRequest), assetResponse, 'app assets should be cache-first');
assert.equal(fetchCalls.length, fetchCountAfterAssetMiss, 'cached app assets should not be fetched again');
assert.equal(await dispatchFetch(request('/assets/main-abc123.css')), assetResponse);
assert.equal(lastMatchOptions?.ignoreVary, true, 'prefetched styles must also match crossorigin stylesheet requests');
assert.equal(await dispatchFetch(request('/screenshots/demo-wide.png')), assetResponse, 'PWA screenshots should be cache-first');

const appearanceRequest = request('/loading-appearance.js');
assert.equal(await dispatchFetch(appearanceRequest), assetResponse);
assert.equal(fetchCalls.at(-1).options.cache, 'no-cache', 'loading appearance bootstrap must revalidate');
assert.equal(stored.get(appearanceRequest.url), assetResponse, 'loading appearance bootstrap should be available offline');
appearanceOffline = true;
assert.equal(await dispatchFetch(appearanceRequest), assetResponse, 'loading appearance bootstrap should fall back to its cached copy');

const rootRequest = request('/', 'navigate');
assert.equal(await dispatchFetch(rootRequest), htmlResponse);
assert.equal(fetchCalls.at(-1).options.cache, 'no-cache', 'HTML navigations must prefer the network');
assert.equal(stored.has('https://aurora.test/app.html'), false, 'the public home must not stand in for the app');
assert.equal(await dispatchFetch(request('/inicio', 'navigate')), assetResponse);
stored.set('https://aurora.test/app.html', htmlResponse);
assert.equal(await dispatchFetch(request('/config?section=data', 'navigate')), htmlResponse, 'offline path routes with query state should fall back to the HTML shell');
assert.equal(stored.has('https://aurora.test/config?section=data'), false, 'query-specific route state must not be cached');
assert.equal(await dispatchFetch(request('/ajustes/dados', 'navigate')), htmlResponse, 'nested settings routes should fall back to the HTML shell offline');
assert.equal(await dispatchFetch(request('/pages/inicio.html', 'navigate')), offlineResponse, 'other pages should show the branded offline page');
stored.delete('https://aurora.test/app.html');
assert.equal(await dispatchFetch(request('/ajustes/dados', 'navigate')), offlineResponse, 'uncached offline routes should show the branded offline page');

assert.match(source, /^const CACHE_NAME = 'aurora-static-v17';$/m);

// Cada build com conteúdo novo precisa publicar um service worker diferente.
const buildDir = await mkdtemp(join(tmpdir(), 'aurora-sw-'));
try {
  await mkdir(join(buildDir, 'assets'));
  await writeFile(join(buildDir, 'index.html'), '<html></html>');
  await writeFile(join(buildDir, 'assets', 'main-a.js'), 'console.log(1)');
  await writeFile(join(buildDir, 'service-worker.js'), 'ignorado');
  const firstVersion = await buildVersion(buildDir, source);
  assert.match(firstVersion, /^[a-f0-9]{12}$/);
  assert.equal(await buildVersion(buildDir, source), firstVersion, 'the same build must keep the same worker version');
  await writeFile(join(buildDir, 'service-worker.js'), 'outro conteúdo');
  assert.equal(await buildVersion(buildDir, source), firstVersion, 'the published worker itself must not change the version');
  await writeFile(join(buildDir, 'assets', 'main-a.js'), 'console.log(2)');
  const secondVersion = await buildVersion(buildDir, source);
  assert.notEqual(secondVersion, firstVersion, 'a new deploy must change the worker version');
  const stamped = stampServiceWorker(source, firstVersion);
  assert.match(stamped, new RegExp(`^const CACHE_NAME = 'aurora-static-v17-${firstVersion}';$`, 'm'));
  assert.equal(stamped.replace(`-${firstVersion}'`, "'"), source, 'stamping must only change the cache name');
  assert.notEqual(stampServiceWorker(source, secondVersion), stamped);
  assert.throws(() => stampServiceWorker(source, 'x/../y'));
  assert.throws(() => stampServiceWorker('const outro = 1;', firstVersion));
} finally {
  await rm(buildDir, { recursive: true, force: true });
}
assert.match(source, /APP_SHELL_ASSET/);
assert.match(source, /APP_ROUTE/);
assert.match(source, /APP_DOCUMENT/);

console.log('Service worker: shell restrito, cache-first de assets, HTML network-first e atualização sob demanda verificados.');
