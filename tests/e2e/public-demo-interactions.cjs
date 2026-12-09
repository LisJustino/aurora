const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const BASE = process.argv[2] || 'http://127.0.0.1:5173';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto(BASE);
  await page.locator('.public-hero').waitFor();

  assert.equal(await page.locator('.public-hero h1').count(), 1);
  assert.equal(await page.locator('.landing-tutorial-tab').count(), 5);
  assert.equal(await page.locator('.landing-tutorial-panel:visible').count(), 1);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

  await page.keyboard.press('Tab');
  assert.equal(await page.locator('.public-site > .skip:first-child').evaluate((link) =>
    document.activeElement === link && link.getAttribute('href') === '#landing-main'), true);

  const themeButton = page.locator('[data-public-control="theme-cycle"]');
  await themeButton.click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  assert.match(await themeButton.getAttribute('title'), /Tema atual: escuro/);
  await themeButton.click();
  assert.match(await themeButton.getAttribute('title'), /Tema atual: automático/);
  await themeButton.click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light');
  assert.match(await themeButton.getAttribute('title'), /Tema atual: claro/);

  const tabs = page.getByRole('tablist', { name: 'Áreas da sua rotina' });
  await tabs.getByRole('tab', { name: 'Hoje' }).click();
  await tabs.getByRole('tab', { name: 'Tarefas' }).click();
  assert.equal(await tabs.getByRole('tab', { name: 'Tarefas' }).getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('.landing-tutorial-panel:visible').getAttribute('data-area'), 'tarefas');

  const faq = page.locator('.public-faq-item').first();
  await faq.locator('summary').click();
  assert.equal(await faq.evaluate((item) => item.open), true);

  await page.setViewportSize({ width: 320, height: 720 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

  // A demonstração é o próprio app, em memória.
  await page.goto(`${BASE}/demonstracao`);
  await page.locator('.demo-strip').waitFor();
  assert.doesNotMatch(await page.locator('body').innerText(), /Ã|Â|ðŸ|â€”|â€|âˆ/);
  await page.locator('.nav a.nav-item[href="/habitos"]').click();
  await page.getByText('Alongar um pouquinho').first().waitFor();
  assert.equal(new URL(page.url()).pathname, '/demonstracao');
  await page.reload();
  await page.getByText('Alongar um pouquinho').first().waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

  assert.deepEqual(errors, []);

  await browser.close();
  console.log('Landing atual: hero, abas, tema, FAQ, navegação da demonstração e responsividade verificados.');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
