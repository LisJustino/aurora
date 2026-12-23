// Fotos do app que o navegador mostra na hora de instalar (manifest), com os dados de exemplo.
// Uso: npm run brand:generate. Sem o Chromium do Playwright, use CHROME_PATH.
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const SHOTS = [
  { file: 'demo-mobile.png', width: 390, height: 844 },
  { file: 'demo-wide.png', width: 1280, height: 720 },
];

const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 0 } });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  for (const { file, width, height } of SHOTS) {
    const page = await browser.newPage({ viewport: { width, height }, locale: 'pt-BR' });
    await page.clock.setFixedTime(new Date('2026-12-22T09:41:00'));
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/inicio?preview`);
    await page.locator('.path-item').first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `${root}public/screenshots/${file}` });
  }
} finally {
  await browser.close();
  await server.close();
}
