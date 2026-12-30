// O caminho principal de Hoje, com cliques de verdade.
const assert = require('node:assert/strict');
const runCases = require('./run-cases.cjs');
/** No celular o campo de escrever abre pelo botão no fim da tela. */
const openCapture = async (page) => {
  const text = page.locator('#capture-text');
  if (await text.isVisible()) return;
  // No computador, o campo fica dentro do "+".
  const isWide = page.viewportSize().width >= 992;
  await page.locator(isWide ? '.app .tab-add' : '#capture-open').click();
  await text.waitFor();
};
const { areaTitle } = require('../support/fake-account.cjs');

const title = async (page) => (await page.locator('#page h1').innerText()).replace(/\s+/g, ' ');
const waitTitle = (page, text) =>
  page.waitForFunction(
    (expected) => document.querySelector('#page h1')?.innerText.replace(/\s+/g, ' ') === expected,
    text,
    { timeout: 4000 },
  );
const row = (page, name) => page.locator('.path-item', { hasText: name });

const cases = {
  async 'no celular, o Safari acha com que cor cobrir a página atrás da barra dele'(page, { width }) {
    // A mesma regra do WebKit (LocalFrameView::fixedContainerEdges), olhando o ponto do meio, embaixo.
    const color = () =>
      page.evaluate(() => {
        const all = document.createElement('style');
        all.textContent = '* { pointer-events: auto !important; }';
        document.head.append(all);
        const hit = document.elementFromPoint(innerWidth / 2, innerHeight - 4);
        all.remove();
        const fixed = hit?.closest('.tabs-floor') || hit;
        const { position, backgroundColor } = getComputedStyle(fixed);
        const { width: wide, height, bottom } = fixed.getBoundingClientRect();
        const isFloor = position === 'fixed' && wide >= innerWidth * 0.9 && height > 10 && bottom === innerHeight;
        return isFloor ? backgroundColor : null;
      });
    if (width >= 992) return assert.equal(await page.locator('.tabs-floor').isVisible(), false);
    const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    assert.equal(await color(), background);
    await page.mouse.wheel(0, 400);
    assert.equal(await color(), background);
  },
  async 'gasto de ontem entra pago, no dia certo'(page, { width }) {
    if (width < 992) return; // no celular, quem adiciona é o "+"
    await openCapture(page);
    await page.locator('#capture-text').fill('mercado 54,90 ontem');
    await page.locator('#capture-preview', { hasText: 'Gasto de' }).waitFor();
    await page.keyboard.press('Enter');
    await page.locator('#toast.show', { hasText: 'Lançado ontem' }).waitFor();
    assert.equal(await page.locator('.path-item', { hasText: 'Mercado' }).count(), 0);
  },
  async 'compra parcelada mostra as parcelas e vai para o cartão'(page, { width }) {
    if (width < 992) return; // no celular, quem adiciona é o "+"
    await openCapture(page);
    await page.locator('#capture-text').fill('tênis 300 em 3x');
    await page.locator('#capture-preview', { hasText: '3x de' }).waitFor();
    await page.keyboard.press('Enter');
    await page.locator('#toast.show', { hasText: 'Lançado em 3x' }).waitFor();
  },
  async 'no computador, o campo de escrever fica só no "+", e guarda o que ficou pela metade'(page, { width }) {
    const text = page.locator('#capture-text');
    if (width < 992) return;
    assert.equal(await text.isVisible(), false);
    await openCapture(page);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'capture-text');
    await text.fill('Meio escrito');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.sheet'));
    assert.equal(await text.isVisible(), false);
    await openCapture(page);
    assert.equal(await text.inputValue(), 'Meio escrito');
    await page.keyboard.press('Enter');
    await waitTitle(page, 'Faltam 8 coisas');
    await page.waitForFunction(() => !document.querySelector('.sheet'));
    await openCapture(page);
    assert.equal(await text.inputValue(), '');
  },
  async 'no computador, abrir a conta ou uma folha não mexe no menu'(page, { width }) {
    if (width < 992) return;
    const menu = page.locator('#tabs');
    const before = await menu.boundingBox();
    await page.locator('.topbar .account-open').click();
    await page.locator('.account-menu.show').waitFor();
    assert.deepEqual(await menu.boundingBox(), before);
    await page.keyboard.press('Escape');
    await page.locator('.app .tab-add').click();
    await page.locator('.sheet.show').waitFor();
    assert.deepEqual(await menu.boundingBox(), before);
  },
  async 'marcar e desfazer'(page) {
    assert.equal(await title(page), 'Faltam 7 coisas');
    await page.locator('.path-now .btn-primary').click();
    await waitTitle(page, 'Faltam 6 coisas');
    await page.locator('#toast-button').click();
    await waitTitle(page, 'Faltam 7 coisas');
  },
  async 'toques rápidos em dois itens valem os dois, e repetir no mesmo não desfaz'(page) {
    await page.evaluate(() => {
      const [first, second] = document.querySelectorAll('.path-item .check[data-action=toggle]');
      for (const mark of [first, first, second]) mark.click();
    });
    await waitTitle(page, 'Faltam 5 coisas');
    await page.waitForTimeout(400);
    assert.equal(await title(page), 'Faltam 5 coisas');
  },
  async 'tocar enquanto a lista desliza também vale'(page) {
    await page.locator('.path-now').evaluate((now) => now.scrollIntoView({ block: 'center' }));
    await page.locator('.path-now .btn-primary').click();
    await page.waitForFunction(() => {
      const moves = document.getAnimations().filter(({ effect }) => effect.target.matches('.path-item'));
      // Parada no começo do caminho, a lista ainda está longe do lugar final.
      for (const move of moves) {
        move.pause();
        move.currentTime = 20;
      }
      return moves.length > 0;
    });
    const mark = await page.locator('.path-item .check').first().boundingBox();
    await page.mouse.click(mark.x + mark.width / 2, mark.y + mark.height / 2);
    await waitTitle(page, 'Faltam 5 coisas');
  },
  async 'deixar para amanhã'(page) {
    await page.locator('.path-now .btn-light').click();
    await waitTitle(page, 'Faltam 6 coisas');
    assert.equal(await page.locator('.path-next', { hasText: 'Enviar o relatório' }).count(), 1);
  },
  async 'três atrasadas passam juntas para amanhã, e dá para desfazer'(page, { width }) {
    if (width < 992) return; // no celular Hoje não tem a caixa de escrever
    const all = page.locator('[data-action=all-later]');
    assert.equal(await all.count(), 0);
    const add = async (text) => {
      await openCapture(page);
      await page.locator('#capture-text').fill(text);
      await page.keyboard.press('Enter');
      await row(page, text).first().waitFor();
    };
    await add('Pagar o boleto');
    await add('Ligar para o banco');
    // Amanhã, com o app ainda aberto, o que ficou de hoje está atrasado.
    await page.clock.setFixedTime(new Date('2026-12-23T09:41:00'));
    await add('Passear');
    await all.click();
    await all.waitFor({ state: 'detached' });
    assert.equal(await page.getByText('Atrasada', { exact: true }).count(), 0);
    await page.locator('#toast-button').click();
    await all.waitFor();
  },
  async 'humor e diário sem sair de Hoje'(page) {
    await page.getByRole('button', { name: 'Bom', exact: true }).click();
    await page.locator('.mood-picker [aria-pressed=true]', { hasText: 'Bom' }).waitFor();
    await page.getByRole('button', { name: 'Escrever no diário' }).click();
    await page.locator('.sheet [name=diary]').fill('Dia bom');
    await page.locator('.sheet [data-action=close-sheet]').click();
    await page.getByRole('button', { name: 'Ler o que escrevi' }).waitFor();
    await page.getByRole('button', { name: 'Anotar sintomas' }).click();
    await page.locator('.sheet.show').waitFor();
    assert.match(page.url(), /inicio/);
  },
  async 'cada toque soma 250 ml até fechar'(page) {
    const add = row(page, 'Beber água').locator('.check');
    await add.click();
    await row(page, '1.500 de 2.000 ml').waitFor();
    await add.click();
    await row(page, '1.750 de 2.000 ml').waitFor();
    await add.click();
    await waitTitle(page, 'Faltam 6 coisas');
  },
  async 'escrever entra na hora certa'(page, { width }) {
    if (width < 992) return; // no celular, quem adiciona é o "+"
    await openCapture(page);
    await page.locator('#capture-text').fill('dentista às 17h !');
    assert.deepEqual(await page.locator('#capture-preview span').allInnerTexts(), ['Hoje', '17h', 'Importante']);
    await page.keyboard.press('Enter');
    await waitTitle(page, 'Faltam 8 coisas');
    const names = await page.locator('.path-item b').allInnerTexts();
    assert.ok(names.indexOf('Dentista') < names.indexOf('Arrumar a casa'));
    assert.ok(names.indexOf('Dentista') > names.indexOf('Consulta'));
  },
  async 'o último passo fecha a tarefa'(page) {
    for (const left of [6, 5, 4]) {
      await page.locator('.path-now .btn-primary').click();
      await waitTitle(page, `Faltam ${left} coisas`);
    }
    await page.getByRole('checkbox', { name: 'Varrer a sala' }).click();
    await page.getByRole('checkbox', { name: 'Tirar o lixo' }).click();
    await waitTitle(page, 'Faltam 3 coisas');
  },
  async 'resolver tudo só com o teclado'(page) {
    for (let count = 0; count < 12 && (await title(page)) !== 'Dia resolvido'; count++) {
      const before = await page.locator('#page').innerText();
      await page.locator('.path-now .btn-primary').focus();
      await page.keyboard.press('Enter');
      await page.waitForFunction((old) => document.querySelector('#page').innerText !== old, before);
      assert.ok(
        await page.evaluate(() => document.querySelector('#page').contains(document.activeElement)),
        'o foco se perdeu',
      );
    }
    assert.equal(await title(page), 'Dia resolvido');
  },
  async 'menu abre a tela e o voltar retorna'(page) {
    await page.locator('#tabs a', { hasText: 'Planejar' }).click();
    await page.locator('.page-titles a:visible, .tab-pages a:visible', { hasText: 'Listas' }).click();
    await waitTitle(page, areaTitle(page, 'Planejar', 'Listas'));
    assert.equal(new URL(page.url()).pathname, '/planejar');
    // Foram dois toques: a área e a aba.
    await page.goBack();
    await page.goBack();
    await waitTitle(page, 'Faltam 7 coisas');
  },
  async 'os nomes do “+” cabem em uma linha, também nos celulares estreitos'(page, { width }) {
    await page.locator('.app .tab-add').click();
    await page.locator('.sheet.show .add-grid').first().waitFor();
    for (const size of width < 992 ? [width, 375, 360] : [width]) {
      await page.setViewportSize({ width: size, height: 780 });
      const broken = await page.locator('.add-grid span').evaluateAll((names) =>
        names
          .filter((name) => {
            const range = document.createRange();
            range.selectNodeContents(name);
            return range.getClientRects().length > 1;
          })
          .map((name) => name.textContent),
      );
      assert.deepEqual(broken, [], `${size} px`);
    }
  },
  async 'nada passa da largura'(page, { width }) {
    if (width >= 992) {
      await openCapture(page);
      await page
        .locator('#capture-text')
        .fill('comprar um presente de aniversário bem bonito para a minha avó 1.250,00 reais sexta');
      await page.keyboard.press('Enter');
    }
    await page.locator('[data-action=done-group]').click();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      0,
    );
  },
};

// Uma terça-feira: no domingo entra mais uma coisa no dia, fechar a semana.
runCases({ url: '/inicio?preview', ready: '.path-now', now: '2026-12-22T09:41:00', cases });
