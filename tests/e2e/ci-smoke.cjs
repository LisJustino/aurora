const { spawn, spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { existsSync } = require('node:fs');
const { createServer } = require('node:net');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const VITE = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
const servers = [];
// O servidor de desenvolvimento usa o projeto de desenvolvimento com uma chave pública de teste: as telas de conta
// aparecem, e os testes que precisam do Supabase simulam as respostas. O build de produção fica sem configuração,
// para conferir que a prévia continua bloqueada nele.
const E2E_SUPABASE_ENV = {
  VITE_SUPABASE_LOCAL_URL: 'https://cltymialatksylhzsitz.supabase.co',
  VITE_SUPABASE_LOCAL_ANON_KEY: 'aurora-e2e-public-key',
};
let DEV_URL;
let PREVIEW_URL;

function findAvailablePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      probe.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        if (!address || typeof address === 'string') {
          reject(new Error('Não foi possível determinar uma porta local disponível.'));
          return;
        }
        resolve(address.port);
      });
    });
  });
}

function startServer(mode, port) {
  const server = spawn(process.execPath, [
    VITE,
    mode,
    '--host',
    '127.0.0.1',
    '--port',
    String(port),
    '--strictPort',
  ], {
    cwd: ROOT,
    env: { ...process.env, CI: '1', ...(mode === 'dev' ? E2E_SUPABASE_ENV : {}) },
    stdio: 'inherit',
  });
  servers.push(server);
  return server;
}

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function waitForServer(server, url) {
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) {
      throw new Error(`O servidor Vite encerrou antes de ficar disponível: ${url}`);
    }
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {}
    await delay(250);
  }
  throw new Error(`Tempo esgotado aguardando o servidor Vite: ${url}`);
}

async function verifyPreviewMissingFiles() {
  const homepage = await fetch(PREVIEW_URL);
  const policy = homepage.headers.get('content-security-policy') || '';
  if (!policy.includes("default-src 'self'")
    || !policy.includes("frame-ancestors 'none'")
    || homepage.headers.get('strict-transport-security') !== 'max-age=31536000; includeSubDomains'
    || homepage.headers.get('x-frame-options') !== 'DENY') {
    throw new Error('Preview não aplicou os headers de segurança definidos em _headers.');
  }
  const cases = [
    ['/src/js/__aurora_missing_asset__.js', 404],
    ['/icons/__aurora_missing_icon__.svg', 404],
    ['/pages/__aurora_missing_page__.html', 404],
    ['/inicio', 200],
  ];
  let notFoundHtml = '';
  for (const [pathname, expectedStatus] of cases) {
    const response = await fetch(`${PREVIEW_URL}${pathname}`);
    const body = await response.text();
    if (response.status !== expectedStatus) {
      throw new Error(`Preview retornou HTTP ${response.status} para ${pathname}; esperado ${expectedStatus}.`);
    }
    if (expectedStatus === 404 && !body.includes('Esta página não existe')) {
      throw new Error(`Preview não serviu 404.html para ${pathname}.`);
    }
    if (pathname === '/pages/__aurora_missing_page__.html') notFoundHtml = body;
  }

  const notFoundStyles = notFoundHtml.match(/<style>([\s\S]*?)<\/style>/)?.[1];
  if (!notFoundStyles?.trim() || /<link\b[^>]*rel=["']stylesheet["']/i.test(notFoundHtml)) {
    throw new Error('404 precisa conter CSS inline e não depender de uma folha externa.');
  }
  const offlineResponse = await fetch(`${PREVIEW_URL}/offline.html`);
  const offlineHtml = await offlineResponse.text();
  const offlineStyles = offlineHtml.match(/<style>([\s\S]*?)<\/style>/)?.[1];
  if (offlineResponse.status !== 200 || offlineStyles !== notFoundStyles) {
    throw new Error('A página offline deve responder 200 e compartilhar o CSS inline do 404.');
  }
  for (const html of [notFoundHtml, offlineHtml]) {
    if (!html.includes('href="/"')
      || !html.includes('src="/icons/favicon.svg"')
      || !html.includes('rel="icon" type="image/svg+xml" href="/icons/favicon.svg"')) {
      throw new Error('As páginas de erro devem usar caminhos absolutos para início e logo.');
    }
  }
  const favicon = await fetch(`${PREVIEW_URL}/icons/favicon.svg`);
  if (favicon.status !== 200) throw new Error('O logo real do Aurora deve responder HTTP 200.');

  const offlineScript = offlineHtml.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  const scriptHash = offlineScript
    ? `sha256-${createHash('sha256').update(offlineScript).digest('base64')}`
    : '';
  const offlinePolicy = offlineResponse.headers.get('content-security-policy') || '';
  if (!scriptHash || !offlinePolicy.includes(`'${scriptHash}'`)) {
    throw new Error('O listener online da página offline deve estar autorizado pela CSP.');
  }
}

function runSuite(file, ...args) {
  console.log(`\n==> ${file}`);
  const result = spawnSync(process.execPath, [
    path.join(ROOT, 'tests', 'e2e', file),
    ...args,
  ], {
    cwd: ROOT,
    env: { ...process.env, CI: '1' },
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${file} terminou com código ${result.status ?? result.signal}.`);
  }
}

function runCrossBrowserSuite(browserName) {
  console.log(`\n==> cross-browser-smoke.cjs (${browserName})`);
  const result = spawnSync(process.execPath, [
    path.join(ROOT, 'tests', 'e2e', 'cross-browser-smoke.cjs'),
    DEV_URL,
  ], {
    cwd: ROOT,
    env: { ...process.env, CI: '1', PLAYWRIGHT_BROWSER: browserName },
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`cross-browser-smoke.cjs (${browserName}) terminou com código ${result.status ?? result.signal}.`);
  }
}

async function stopServers() {
  for (const server of servers.reverse()) {
    if (server.exitCode === null) server.kill();
  }
}

async function main() {
  if (!existsSync(VITE)) throw new Error('Vite não está instalado. Execute npm ci antes dos testes E2E.');
  if (!existsSync(path.join(ROOT, 'dist', 'index.html'))) {
    throw new Error('Build ausente. Execute npm run build antes dos testes E2E do CI.');
  }

  const devPort = await findAvailablePort();
  let previewPort = await findAvailablePort();
  while (previewPort === devPort) previewPort = await findAvailablePort();
  DEV_URL = `http://127.0.0.1:${devPort}`;
  PREVIEW_URL = `http://127.0.0.1:${previewPort}`;
  const devServer = startServer('dev', devPort);
  const previewServer = startServer('preview', previewPort);
  await Promise.all([
    waitForServer(devServer, DEV_URL),
    waitForServer(previewServer, PREVIEW_URL),
  ]);
  await verifyPreviewMissingFiles();

  // runSuite('design-system.cjs', DEV_URL);
  // runSuite('visual-captures.cjs', DEV_URL);
  // runSuite('loading-screen.cjs', DEV_URL);
  // runSuite('public-demo-interactions.cjs', DEV_URL);
  // runSuite('mobile-landing-matrix.cjs', DEV_URL);
  // runSuite('task-swipe.cjs', DEV_URL);
  // runSuite('habits-app-experience.cjs', DEV_URL);
  // runSuite('dashboard-hierarchy.cjs', DEV_URL);
  // runSuite('data-controls.cjs', DEV_URL);
  // runSuite('pwa-install.cjs', DEV_URL);
  // runSuite('pwa-update.cjs', PREVIEW_URL);
  runSuite('auth-callback-loading.cjs', PREVIEW_URL);
  runSuite('offline-confirmation.cjs', DEV_URL);
  runSuite('signup-birthdate.cjs', DEV_URL);
  runSuite('auth-flows.cjs');
  runSuite('app-shell-quick-actions.cjs', DEV_URL);
  runSuite('accessibility.cjs', DEV_URL);
  runSuite('custom-select.cjs', DEV_URL);
  runSuite('cycle-intimacy.cjs', DEV_URL);
  runSuite('tutorial-video-media.cjs', DEV_URL);
  runSuite('finance-improvements.cjs', DEV_URL);
  runSuite('planning-lists.cjs', DEV_URL);
  runSuite('weekly-review-flow.cjs', DEV_URL);
  runSuite('modal-scroll-lock.cjs', DEV_URL);
  runSuite('auth-preview-boundary.cjs', DEV_URL, PREVIEW_URL);
  if (process.env.RUN_BROWSER_MATRIX === '1') {
    runCrossBrowserSuite('firefox');
    runCrossBrowserSuite('webkit');
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await stopServers();
    process.exit(process.exitCode || 0);
  });
