const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { completeProfile } = require('./setup.cjs');

const BASE = process.argv[2] || 'http://127.0.0.1:5173';

async function checkLandingInstallAndContrast(page) {
  const link = page.locator('.landing-trust-privacy a');
  const trustCards = page.locator('.landing-trust-grid > article');
  assert.equal(await trustCards.count(), 4, 'seção de confiança apresenta os quatro pilares');
  assert.match(await trustCards.nth(3).innerText(), /computador e no celular/i);
  for (const theme of ['light', 'dark']) {
    await page.evaluate((value) => { document.documentElement.dataset.theme = value; }, theme);
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await link.evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const foreground = await link.evaluate((element) => getComputedStyle(element).color);
      const bounds = await link.boundingBox();
      const paragraph = link.locator('xpath=..');
      const paragraphColor = await paragraph.evaluate((element) => getComputedStyle(element).color);
      await paragraph.evaluate((element) => { element.style.color = 'transparent'; });
      await link.evaluate((element) => { element.style.visibility = 'hidden'; });
      const background = await page.screenshot({ clip: bounds });
      await link.evaluate((element) => { element.style.visibility = ''; });
      await paragraph.evaluate((element, color) => { element.style.color = color; }, paragraphColor);
      const minimum = await page.evaluate(async ({ image, foregroundColor }) => {
        const bitmap = new Image();
        bitmap.src = `data:image/png;base64,${image}`;
        await bitmap.decode();
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        context.drawImage(bitmap, 0, 0);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
        const luminance = (rgb) => rgb.map((value) => {
          const channel = value / 255;
          return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
        }).reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0);
        const probe = document.createElement('canvas');
        probe.width = probe.height = 1;
        const probeCtx = probe.getContext('2d', { willReadFrequently: true });
        probeCtx.fillStyle = foregroundColor;
        probeCtx.fillRect(0, 0, 1, 1);
        const text = luminance(Array.from(probeCtx.getImageData(0, 0, 1, 1).data.slice(0, 3)));
        let lowest = Infinity;
        for (let index = 0; index < pixels.length; index += 4) {
          const surface = luminance(Array.from(pixels.slice(index, index + 3)));
          lowest = Math.min(lowest, (Math.max(text, surface) + .05) / (Math.min(text, surface) + .05));
        }
        return lowest;
      }, { image: background.toString('base64'), foregroundColor: foreground });
      assert.ok(minimum >= 4.5, `contraste do link em ${theme}/${width}px: ${minimum.toFixed(2)}:1`);
      assert.ok(await trustCards.evaluateAll((items) => items.every((item) =>
        parseFloat(getComputedStyle(item.querySelector('p')).fontSize) >= 14 && item.scrollWidth <= item.clientWidth)),
      `pilares legíveis e sem corte em ${theme}/${width}px`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        `landing sem overflow em ${theme}/${width}px`);
      const tabList = page.locator('.landing-tutorial-tabs');
      if (width <= 700) {
        assert.ok(await page.locator('.landing-tutorial-scroll-hint').isVisible(),
          `landing orienta a rolagem das abas em ${width}px`);
        assert.ok(await tabList.evaluate((element) => element.scrollWidth > element.clientWidth),
          `abas da landing têm conteúdo rolável em ${width}px`);
        await tabList.evaluate((element) => { element.scrollLeft = element.scrollWidth; });
        await page.waitForFunction(() =>
          document.querySelector('.landing-tutorial-tabs')?.dataset.scrollEdge === 'start');
      } else {
        await page.waitForFunction(() => !document.querySelector('.landing-tutorial-tabs')?.hasAttribute('data-scroll-edge'));
      }
    }
  }
}

async function checkContrast(page) {
  await page.goto(new URL('/tests/component-fixture.html', BASE).toString());
  const failures = await page.evaluate(async () => {
    const { PALETTES } = await import('/src/js/features/appearance/palettes.js');
    const transitionOverride = document.createElement('style');
    transitionOverride.textContent = '*, *::before, *::after { transition: none !important; }';
    document.head.append(transitionOverride);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const color = (value) => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = value;
      context.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
      return { r, g, b, a: a / 255 };
    };
    const over = (foreground, background) => ({
      r: foreground.r * foreground.a + background.r * (1 - foreground.a),
      g: foreground.g * foreground.a + background.g * (1 - foreground.a),
      b: foreground.b * foreground.a + background.b * (1 - foreground.a),
      a: 1,
    });
    const luminance = ({ r, g, b }) => [r, g, b]
      .map((value) => {
        const channel = value / 255;
        return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
      })
      .reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0);
    const ratio = (foreground, background) => {
      const text = luminance(over(foreground, background));
      const surface = luminance(background);
      return (Math.max(text, surface) + .05) / (Math.min(text, surface) + .05);
    };
    const computedColor = (element, property) => color(getComputedStyle(element)[property]);
    const failures = [];
    document.querySelector('.main').dataset.route = 'planejar';
    document.querySelector('input[type="text"]').scrollIntoView();

    for (const [palette, [, primary, accent]] of Object.entries(PALETTES)) {
      const root = document.documentElement;
      root.dataset.palette = palette;
      root.style.setProperty('--p', primary);
      root.style.setProperty('--pd', accent);
      for (const theme of ['light', 'dark']) {
        root.dataset.theme = theme;
        for (const contrast of ['normal', 'high']) {
          root.dataset.contrast = contrast;
          void root.offsetWidth;
          const checks = [
            ['.btn:not(.primary):not(.danger):not(.ghost):not([disabled])', 4.5, 'botão secundário'],
            ['.btn.primary:not([disabled])', 4.5, 'botão primário'],
            ['.btn.danger:not([disabled])', 4.5, 'botão destrutivo'],
            ['.chip[aria-pressed="true"]', 4.5, 'filtro ativo'],
            ['input[type="text"]', 4.5, 'campo de texto'],
            ['.badge.ok', 4.5, 'selo de sucesso'],
            ['.badge.warn', 4.5, 'selo de aviso'],
            ['.badge.bad', 4.5, 'selo de erro'],
          ];
          for (const [selector, minimum, label] of checks) {
            const element = document.querySelector(selector);
            if (!element) {
              failures.push(`${palette} ${theme}/${contrast}: componente ausente (${label})`);
              continue;
            }
            const foreground = computedColor(element, 'color');
            const style = getComputedStyle(element);
            const background = color(style.backgroundColor);
            const measured = ratio(foreground, background);
            if (measured < minimum) {
              failures.push(`${palette} ${theme}/${contrast}: ${label} ${measured.toFixed(2)}:1 (mín. ${minimum}:1)`);
            }
          }

          const card = document.querySelector('.card');
          const focus = color(getComputedStyle(root).getPropertyValue('--focus').trim());
          const surface = computedColor(card, 'backgroundColor');
          const page = color(getComputedStyle(root).getPropertyValue('--bg').trim());
          if (ratio(focus, surface) < 3 || ratio(focus, page) < 3) {
            failures.push(`${palette} ${theme}/${contrast}: anel de foco abaixo de 3:1`);
          }
        }
      }
    }
    return failures;
  });
  assert.deepEqual(failures, [], failures.slice(0, 12).join('\n'));
}

(async () => {
  const browser = await chromium.launch();
  try {
    const publicPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    publicPage.on('pageerror', (error) => errors.push(error.message));
    await publicPage.goto(BASE);
    await publicPage.emulateMedia({ reducedMotion: 'no-preference' });
    await checkLandingInstallAndContrast(publicPage);

    const trigger = publicPage.getByRole('button', { name: 'Abrir acessibilidade' });
    assert.equal(await trigger.count(), 0, 'acessibilidade não fica no cabeçalho da landing');
    assert.equal(await publicPage.locator('.theme-trigger').count(), 1, 'tema continua disponível no cabeçalho da landing');

    await publicPage.locator('.public-hero').getByRole('link', { name: 'Testar na demonstração' }).click();
    await publicPage.getByRole('link', { name: /Planejar/ }).waitFor();
    await publicPage
      .getByRole('link', { name: '1 tarefa atrasada Planejar' })
      .waitFor();
    assert.equal(await trigger.count(), 0, 'acessibilidade não fica no cabeçalho da demonstração');

    const systemPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await systemPage.emulateMedia({ reducedMotion: 'reduce' });
    await systemPage.goto(BASE);
    await systemPage.locator('.public-hero').getByRole('link', { name: 'Testar na demonstração' }).click();
    await systemPage.evaluate(() => {
      window.__scrollCalls = [];
      const original = Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView = function (options) {
        const behavior = options && typeof options === 'object' && options.behavior;
        window.__scrollCalls.push({
          behavior: behavior || getComputedStyle(document.documentElement).scrollBehavior || 'auto',
        });
        return original.call(this, options);
      };
      const originalScrollTo = window.scrollTo.bind(window);
      window.scrollTo = (options, ...rest) => {
        const behavior = options && typeof options === 'object' && options.behavior;
        window.__scrollCalls.push({
          behavior: behavior || getComputedStyle(document.documentElement).scrollBehavior || 'auto',
        });
        return originalScrollTo(options, ...rest);
      };
    });
    await systemPage.getByRole('link', { name: /Planejar/ }).click();
    await systemPage.waitForFunction(() => window.__scrollCalls.length > 0);
    const systemScroll = await systemPage.evaluate(() => window.__scrollCalls.at(-1));
    assert.equal(systemScroll.behavior, 'auto', 'a demonstração deve respeitar a preferência de movimento do sistema');
    await systemPage.close();

    await publicPage.setViewportSize({ width: 640, height: 900 });
    assert.ok(await publicPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sem overflow horizontal em viewport de 640 CSS px');
    await publicPage.setViewportSize({ width: 320, height: 740 });
    assert.ok(await publicPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sem overflow horizontal em viewport de 320 CSS px');
    assert.deepEqual(errors, [], errors.join('\n'));

    const appContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const appPage = await appContext.newPage();
    appPage.on('pageerror', (error) => errors.push(error.message));
    const previewUrl = new URL(BASE);
    previewUrl.searchParams.set('preview', '1');
    previewUrl.hash = 'inicio';
    await appPage.goto(previewUrl.toString());
    await completeProfile(appPage);
    assert.equal(await appPage.locator('#accessibility-trigger').count(), 0, 'acessibilidade não fica no cabeçalho autenticado');
    assert.notEqual(await appPage.locator('.app > .topbar .wordmark').evaluate((wordmark) =>
      getComputedStyle(wordmark).display), 'none', 'cabeçalho autenticado mostra a marca completa no desktop');
    await appPage.setViewportSize({ width: 390, height: 844 });
    assert.notEqual(await appPage.locator('.app > .topbar .wordmark').evaluate((wordmark) =>
      getComputedStyle(wordmark).display), 'none', 'cabeçalho autenticado mostra a marca completa no celular');
    await appPage.setViewportSize({ width: 1280, height: 900 });
    assert.equal(await appPage.locator('.theme-trigger').count(), 1, 'tema continua disponível no cabeçalho');
    await appPage.evaluate(() => { location.hash = 'config?section=personalization'; });
    await appPage.locator('#settings-accessibility-readable').waitFor();
    for (const id of ['settings-accessibility-contrast', 'settings-accessibility-readable', 'settings-accessibility-links', 'settings-accessibility-motion']) {
      assert.equal(await appPage.locator(`#${id}`).count(), 1, `${id} fica disponível em Ajustes`);
    }
    await appPage.locator('#settings-accessibility-motion').click();
    await appPage.getByText('Salvo nesta demonstração.').waitFor({ state: 'visible' });
    await appPage.waitForFunction(() => document.documentElement.dataset.motion === 'reduce');
    await appPage.evaluate(() => { location.hash = 'inicio'; });
    const homeTaskInput = appPage.locator('.home-quick-form input[name="title"]');
    await homeTaskInput.waitFor();
    await homeTaskInput.focus();
    assert.equal(await homeTaskInput.evaluate((input) => input === document.activeElement), true, 'o formulário rápido da Home permanece acessível por foco');
    assert.equal(await appPage.getByRole('button', { name: 'Como usar?' }).count(), 1, 'Como usar? mantém o rótulo visível como nome acessível');
    assert.deepEqual(errors, [], errors.join('\n'));

    await checkContrast(publicPage);
    await publicPage.setViewportSize({ width: 390, height: 844 });
    const mobileTargetSizes = await publicPage.evaluate(() =>
      ['.task .tt', '.fr .pk'].map((selector) => {
        const element = document.querySelector(selector);
        if (!element) return { selector, height: null };
        return { selector, height: element.getBoundingClientRect().height };
      }),
    );
    assert.ok(mobileTargetSizes.every(({ height }) => height >= 44),
      `alvos de tarefa e pagamento têm pelo menos 44 px no celular: ${JSON.stringify(mobileTargetSizes)}`);
    await publicPage.keyboard.press('Tab');
    const focusStyle = await publicPage.evaluate(() => {
      const style = getComputedStyle(document.activeElement);
      return { outlineStyle: style.outlineStyle, outlineWidth: Number.parseFloat(style.outlineWidth) };
    });
    assert.equal(focusStyle.outlineStyle, 'solid');
    assert.ok(focusStyle.outlineWidth >= 3, 'o foco de teclado deve ser visível e ter espessura mínima de 3 px');
    console.log('Acessibilidade: disclosure/Escape/foco, movimento reduzido no sistema e na preferência salva, contraste de componentes em 14 paletas e reflow em 320/640 px aprovados.');
    await appContext.close();
    await publicPage.context().close();
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
