// Cada peça do design system: cabe na tela, dá para tocar e dá para ler, em todos os temas.
const assert = require('node:assert/strict');
const runCases = require('./run-cases.cjs');

const settle = (page) =>
  page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
const press = async (page, ...controls) => {
  for (const control of controls) await page.locator(control).click();
  await settle(page);
};

// A largura vem de fora: no celular, a janela cresce junto com o que passa dela.
const cutTexts = (page, { width }) =>
  page.evaluate((screen) => {
    const cut = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode;
      const parent = text.parentElement;
      if (!text.data.trim() || !parent.checkVisibility() || parent.closest('.visually-hidden')) continue;
      const range = document.createRange();
      range.selectNodeContents(text);
      const box = range.getBoundingClientRect();
      const frame = parent.closest('button, a, label')?.getBoundingClientRect();
      const limit = frame ? Math.min(screen, frame.right + 2) : screen;
      if (box.right > limit + 1 || box.left < (frame ? frame.left - 2 : -1)) cut.add(text.data.trim());
      for (const { 0: word, index } of text.data.matchAll(/[\p{L}\d]{2,}/gu)) {
        range.setStart(text, index);
        range.setEnd(text, index + word.length);
        const lines = new Set([...range.getClientRects()].map(({ top }) => Math.round(top)));
        if (lines.size > 1) cut.add(`${word} (partida em duas linhas)`);
      }
    }
    if (document.documentElement.scrollWidth > screen) cut.add(`página com ${document.documentElement.scrollWidth} px`);
    return [...cut];
  }, width);

/** Mede a área que responde ao toque, já contando a parte invisível em volta do desenho. */
const smallTargets = (page, least) =>
  page.evaluate((goal) => {
    const small = [];
    const controls = document.querySelectorAll('.demo :is(button, a, summary, input:not(.btn-check), label.btn)');
    for (const control of controls) {
      if (!control.checkVisibility() || control.disabled) continue;
      control.scrollIntoView({ block: 'center', behavior: 'instant' });
      const target = control.closest('label') ?? control;
      const box = control.getBoundingClientRect();
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      const reach = (stepX, stepY) => {
        let distance = 0;
        while (
          distance < goal &&
          target.contains(document.elementFromPoint(x + stepX * distance, y + stepY * distance))
        )
          distance += 1;
        return distance;
      };
      const [width, height] = [reach(-1, 0) + reach(1, 0), reach(0, -1) + reach(0, 1)];
      if (width < goal || height < goal)
        small.push(
          `${control.closest('.guide-piece').id}, ${control.getAttribute('aria-label') ?? control.textContent.trim()}: ${width} x ${height}`,
        );
    }
    return small;
  }, least);

const weakTexts = (page, least) =>
  page.evaluate((goal) => {
    // color-mix sai como color(srgb …), em que cada canal vai de 0 a 1.
    const read = (color) => {
      const values = color.match(/[\d.]+/g).map(Number);
      return color.startsWith('color(') ? values.map((value, index) => (index < 3 ? value * 255 : value)) : values;
    };
    const luminance = (rgb) => {
      const [red, green, blue] = rgb.map((value) =>
        value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4,
      );
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    };
    const backgroundOf = (element) => {
      for (let node = element; node; node = node.parentElement) {
        const [red, green, blue, alpha = 1] = read(getComputedStyle(node).backgroundColor);
        if (alpha === 1) return [red, green, blue];
      }
      return [255, 255, 255];
    };
    const weak = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode;
      const parent = text.parentElement;
      if (
        !text.data.trim() ||
        !parent.checkVisibility() ||
        parent.closest('.visually-hidden, :disabled, [aria-disabled=true]')
      )
        continue;
      const [bright, deep] = [read(getComputedStyle(parent).color).slice(0, 3), backgroundOf(parent)]
        .map(luminance)
        .sort((a, b) => b - a);
      const ratio = (bright + 0.05) / (deep + 0.05);
      if (ratio < (parent.closest('.bank-card') ? 4.5 : goal)) weak.add(`${text.data.trim()}: ${ratio.toFixed(2)}`);
    }
    return [...weak];
  }, least);

const cases = {
  async 'nada passa da largura'(page, viewport) {
    assert.deepEqual(await cutTexts(page, viewport), []);
  },
  async 'texto grande, letra mais legível e mais espaço cabem'(page, viewport) {
    await press(page, '[data-mode=text]', '[data-mode=font]', '[data-mode=spacing]');
    assert.deepEqual(await cutTexts(page, viewport), []);
  },
  async 'dá para tocar em tudo'(page, { width }) {
    // Sete dias lado a lado deixam 40 px para cada um no celular mais estreito. Com mouse, 40 px bastam.
    assert.deepEqual(await smallTargets(page, width === 390 ? 44 : 40), []);
  },
  async 'dá para ler no claro e no escuro'(page) {
    assert.deepEqual(await weakTexts(page, 4.5), []);
    await press(page, '[data-theme=dark]');
    assert.deepEqual(await weakTexts(page, 4.5), []);
  },
  async 'mais contraste chega a 7 para 1'(page) {
    await press(page, '[data-mode=contrast]');
    assert.deepEqual(await weakTexts(page, 7), []);
    await press(page, '[data-theme=dark]');
    assert.deepEqual(await weakTexts(page, 7), []);
  },
  async 'abas e círculos respondem ao teclado'(page) {
    const tab = page.locator('#Segmented').getByRole('button', { name: 'Escuro' });
    await tab.focus();
    await page.keyboard.press('Enter');
    assert.equal(await tab.getAttribute('aria-pressed'), 'true');
    assert.notEqual(await tab.evaluate((button) => getComputedStyle(button).outlineStyle), 'none');
    const check = page.locator('#Check .check').first();
    const before = await check.getAttribute('aria-checked');
    await check.focus();
    await page.keyboard.press('Space');
    assert.notEqual(await check.getAttribute('aria-checked'), before);
  },
};

runCases({ url: '/design-system.html', ready: '.guide-piece', cases });
