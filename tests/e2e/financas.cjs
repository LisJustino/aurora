// Finanças com cliques de verdade: lançar, transferir, pagar, conta fixa e o filtro do mês.
const assert = require('node:assert/strict');
const runCases = require('./run-cases.cjs');

const open = (page, tab) => page.locator('.segmented a:visible, #tabs a:visible', { hasText: tab }).first().click();
const sheet = (page) => page.locator('.sheet.show');
const save = async (page) => {
  await sheet(page).locator('[data-action=save]').click();
  await page.waitForFunction(() => !document.querySelector('.offcanvas.show, .offcanvas-backdrop'));
};
const launch = async (page, name) => {
  // No celular os lançamentos saem do "+".
  if (page.viewportSize().width >= 992) return page.locator('#dock').getByRole('button', { name }).click();
  await page.locator('#tabs .tab-add').click();
  const type = { Gastei: 'Gasto', Recebi: 'Entrada', Transferi: 'Transferência' }[name];
  await page.locator('.sheet.show .add-grid').getByRole('button', { name: type }).click();
  await sheet(page).waitFor();
};
const left = (page) => page.locator('.amount .visually-hidden').first().innerText();

const cases = {
  async 'gasto novo muda o mês, e desfazer volta'(page) {
    const before = await left(page);
    await launch(page, 'Gastei');
    await save(page).catch(() => {});
    await sheet(page).getByText('Falta o valor.').waitFor();
    await sheet(page).locator('[name=amount]').fill('3290');
    await sheet(page).locator('[name=title]').fill('farmácia');
    await sheet(page)
      .getByRole('group', { name: 'Pagou com' })
      .getByRole('button', { name: 'Conta do dia a dia' })
      .click();
    await save(page);
    assert.notEqual(await left(page), before);
    await page.locator('.list-row', { hasText: 'Farmácia' }).first().waitFor();
    await page.locator('#toast-button').click();
    await page.waitForFunction((text) => document.querySelector('.amount .visually-hidden').innerText === text, before);
  },
  async 'as parcelas ficam atrás de Parcelar'(page) {
    await launch(page, 'Gastei');
    await sheet(page).locator('[name=amount]').fill('30000');
    await sheet(page).locator('[name=title]').fill('tênis');
    assert.equal(await sheet(page).getByRole('button', { name: '3x', exact: true }).count(), 0);
    await sheet(page).locator('[data-action=show-times]').click();
    await sheet(page).getByRole('button', { name: '3x', exact: true }).click();
    await sheet(page)
      .getByText(/3x de R\$\s*100,00/)
      .first()
      .waitFor();
    await save(page);
    await page.locator('.list-row', { hasText: 'Tênis' }).first().waitFor();
  },
  async 'transferir muda os dois saldos'(page) {
    await launch(page, 'Transferi');
    await sheet(page).locator('[name=amount]').fill('10000');
    await save(page);
    await open(page, 'Contas');
    await page.locator('.list-row', { hasText: 'Reserva' }).getByText('500,00').waitFor();
  },
  async 'pagar a fatura zera o que estava em aberto'(page) {
    await open(page, 'Contas');
    await page.locator('.card-link').click();
    await page.getByRole('button', { name: 'Pagar fatura' }).click();
    await sheet(page).waitFor();
    await save(page);
    await page.locator('.bank-card', { hasText: 'Fatura paga' }).waitFor();
  },
  async 'cartão novo aparece em Contas'(page) {
    await open(page, 'Contas');
    await page.locator('[data-action=new-account]').click();
    await sheet(page).getByRole('button', { name: 'Cartão', exact: true }).click();
    await sheet(page).locator('[name=name]').fill('Roxinho');
    await sheet(page).locator('[name=closingDay]').fill('10');
    await save(page);
    await page.locator('.bank-card', { hasText: 'Roxinho' }).waitFor();
  },
  async 'conta fixa muda o valor'(page) {
    await open(page, 'Planos');
    await page.locator('.list-row', { hasText: 'Academia' }).click();
    await sheet(page).locator('[name=cents]').fill('12000');
    await save(page);
    await page.locator('.list-row', { hasText: 'Academia' }).getByText('120,00').waitFor();
  },
  async 'outro mês e o botão de voltar'(page) {
    await page.getByRole('button', { name: 'Anterior' }).click();
    await page.getByText('Sobrou').waitFor();
    await page.getByRole('button', { name: 'Voltar para este mês' }).click();
    await page.getByText('Sobra este mês').waitFor();
  },
  async 'extrato: escolher o arquivo, conferir e trazer'(page) {
    await open(page, 'Contas');
    await page.getByText('Trazer extrato do banco').click();
    const text = 'Data;Descrição;Valor\n22/12/2026;Livraria;-45,00\n21/12/2026;Pix recebido;30,00';
    await page.locator('[name=file]').setInputFiles({ name: 'e.csv', mimeType: 'text/csv', buffer: Buffer.from(text) });
    await page.getByRole('button', { name: 'Trazer 2 lançamentos' }).click();
    await page.locator('.list-row, .entry-table tr', { hasText: 'Livraria' }).waitFor();
  },
  async 'lançamentos: na tela larga é uma tabela, e a categoria muda na linha'(page, { width }) {
    await page.goto(`${new URL(page.url()).origin}/financas?preview&tela=lancamentos`);
    await page.locator('#page h1').waitFor();
    if (width < 1100) {
      assert.equal(await page.locator('.entry-table').count(), 0);
      return page.locator('.list-row', { hasText: 'Streaming' }).waitFor();
    }
    const row = page.locator('.entry-table tr', { hasText: 'Streaming' }).first();
    const category = row.getByRole('combobox', { name: 'Categoria de Streaming' });
    const now = () => category.evaluate((select) => select.selectedOptions[0].text);
    assert.equal(await now(), 'Lazer');
    await category.focus();
    await category.selectOption('Compras');
    await page.locator('#toast.show', { hasText: 'Agora em Compras' }).waitFor();
    assert.equal(await now(), 'Compras');
    assert.equal(await page.evaluate(() => document.activeElement.tagName), 'SELECT', 'o foco fica na linha');
    await page.locator('#toast-button').click();
    await page.waitForFunction(() => document.querySelector('[aria-label="Categoria de Streaming"]').value === 'Lazer');
    // Desistir da nova deixa como estava. Criar já usa.
    await category.selectOption({ label: 'Nova categoria…' });
    await sheet(page).waitFor();
    await page.keyboard.press('Escape');
    await page.locator('.sheet').waitFor({ state: 'detached' });
    assert.equal(await now(), 'Lazer');
    await category.selectOption({ label: 'Nova categoria…' });
    await sheet(page).locator('[name=label]').fill('Assinaturas');
    await save(page);
    await page.locator('#toast.show', { hasText: 'Agora em Assinaturas' }).waitFor();
    assert.equal(await now(), 'Assinaturas');
    await row.getByRole('button', { name: 'Streaming' }).click();
    assert.equal(await sheet(page).locator('[name=title]').inputValue(), 'Streaming');
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1000, height: 800 });
    await page.locator('.list-row', { hasText: 'Streaming' }).waitFor();
  },
  async 'nada passa da largura'(page, { width }) {
    for (const tab of ['', 'contas', 'planos', 'mei', 'lancamentos', 'fatura', 'trazer-extrato']) {
      await page.goto(`${new URL(page.url()).origin}/financas?preview${tab && `&tela=${tab}`}`);
      await page.locator('#page h1').waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, tab);
    }
  },
};

runCases({ url: '/financas?preview', ready: '.amount', now: '2026-12-22T09:41:00', cases });
