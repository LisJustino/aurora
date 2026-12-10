const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const base = process.argv[2] || 'http://127.0.0.1:5179';

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });

    await page.goto(`${base}/?preview#inicio`);
    const journey = page.getByRole('region', { name: 'Seu dia em movimento' });
    await journey.waitFor({ state: 'visible' });
    assert.equal(await journey.getByText('Marcar consulta de rotina').count(), 1);
    assert.equal(await page.locator('.home-bento-tile--cycle').count(), 0);

    const taskProgress = page.locator('.home-bento-tile--plan .home-bento-progress');
    assert.equal(await taskProgress.getAttribute('aria-hidden'), 'true');
    const progressLayout = await taskProgress.evaluate((track) => ({
      track: track.getBoundingClientRect().width,
      fill: track.firstElementChild.getBoundingClientRect().width,
      height: track.getBoundingClientRect().height,
    }));
    assert.ok(progressLayout.height >= 3 && progressLayout.fill > 0 && progressLayout.fill < progressLayout.track);

    const tiles = page.locator('.home-bento-tile');
    assert.ok(await tiles.count() > 0, 'deve existir ao menos um resumo de área');
    const tileRoutes = {
      'home-bento-tile--plan': '/planejar',
      'home-bento-tile--water': '/habitos',
      'home-bento-tile--finances': '/financas',
      'home-bento-tile--cycle': '/ciclo',
      'home-bento-tile--habits': '/habitos',
    };
    for (const tile of await tiles.all()) {
      const { href, className } = await tile.evaluate((element) => ({
        href: element.getAttribute('href'),
        className: element.className,
      }));
      const areaClass = className.split(/\s+/).find((name) => Object.hasOwn(tileRoutes, name));
      assert.equal(href, tileRoutes[areaClass], `rota de resumo inválida para ${areaClass}`);
    }

    const defaultTones = await page.locator('.home-bento-tile .home-bento-icon').evaluateAll((icons) =>
      [...new Set(icons.map((icon) => getComputedStyle(icon).color))],
    );
    assert.ok(defaultTones.length > 1, 'as áreas padrão devem ter tons visuais distintos');
    await page.evaluate(() => document.documentElement.style.setProperty('--area-planning', '#b5432a'));
    assert.equal(
      await page.locator('.home-bento-tile--plan .home-bento-icon').evaluate((icon) => getComputedStyle(icon).color),
      'rgb(181, 67, 42)',
      'a preferência de cor de Planejar deve prevalecer sobre o tom padrão',
    );
    await page.evaluate(() => document.documentElement.style.removeProperty('--area-planning'));

    for (const theme of ['light', 'dark']) {
      await page.evaluate((value) => { document.documentElement.dataset.theme = value; }, theme);
      for (const width of [320, 390, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true,
          `Início não deve ter overflow horizontal em ${width}px no tema ${theme}`,
        );
      }
    }
    assert.deepEqual(errors, [], 'Início não deve apresentar erros no console');
    console.log('OK — jornada, resumos de áreas, privacidade do Ciclo e responsividade');
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
