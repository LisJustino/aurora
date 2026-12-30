// Abre a página num servidor próprio e roda cada caso no celular, no celular estreito e no computador.
// Uso: npm run test:tela, ou npm run test:site para o site montado.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
// Nada sai da máquina: só o servidor do próprio teste responde.
const OFFLINE_ARGS = [
  '--no-proxy-server',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost',
];
const SIZES = {
  celular: { width: 390, height: 844 },
  estreito: { width: 320, height: 640 },
  computador: { width: 1366, height: 800 },
};

async function serveSource() {
  const { createServer } = await import('vite');
  const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
  await server.listen();
  return { base: `http://127.0.0.1:${server.httpServer.address().port}`, close: () => server.close() };
}

/**
 * @typedef {import('playwright').Page} Page
 * @typedef {{ width: number, height: number, [name: string]: any }} Scene tamanho da tela e o que `prepare` devolveu
 *
 * @param {object} options
 * @param {string} options.url
 * @param {string} options.ready o que precisa aparecer antes de o caso começar
 * @param {Record<string, (page: Page, scene: Scene) => Promise<void>>} options.cases
 * @param {string} [options.now] dia e hora em que o app acha que está. Sem ele, vale o relógio de verdade ou o de `prepare`
 * @param {(page: Page, base: string) => Promise<object>} [options.prepare] roda antes de abrir a página
 * @param {() => Promise<{ base: string, close: () => unknown }>} [options.serve] sem ele, vale o código como está
 */
module.exports = async function runCases({ url, ready, cases, now, prepare = async () => ({}), serve = serveSource }) {
  const server = await serve();
  const { base } = server;
  const browser = await chromium.launch({ args: OFFLINE_ARGS, executablePath: process.env.CHROME_PATH || undefined });
  let failed = 0;
  // `TELA=celular` roda um tamanho só, para dividir uma tela demorada em partes.
  const only = process.env.TELA;
  assert.ok(!only || SIZES[only], `Tamanho desconhecido: ${only}`);
  for (const [size, viewport] of Object.entries(SIZES).filter(([name]) => !only || name === only)) {
    for (const [name, run] of Object.entries(cases)) {
      const phone = viewport.width < 992;
      const context = await browser.newContext({ viewport, hasTouch: phone, isMobile: phone, locale: 'pt-BR' });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      if (now) await page.clock.setFixedTime(new Date(now));
      try {
        const scene = await prepare(page, base);
        await page.goto(base + url);
        await page.locator(ready).first().waitFor();
        await run(page, { ...viewport, ...scene });
        assert.deepEqual(errors, []);
        console.log(`ok     ${size}: ${name}`);
      } catch (error) {
        failed += 1;
        console.error(`FALHOU ${size}: ${name}\n       ${error.message.split('\n').slice(0, 12).join('\n       ')}`);
      }
      await context.close();
    }
  }
  await browser.close();
  await server.close();
  if (failed) process.exitCode = 1;
};
