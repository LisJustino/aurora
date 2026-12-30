// Finanças com cliques de verdade: lançar, transferir, pagar, conta fixa e o filtro do mês.
const assert = require('node:assert/strict');
const runCases = require('./run-cases.cjs');

const open = (page, tab) => page.locator('.page-titles a:visible, #tabs a:visible', { hasText: tab }).first().click();
const sheet = (page) => page.locator('.sheet.show');
const save = async (page) => {
  await sheet(page).locator('[data-action=save]').click();
  await page.waitForFunction(() => !document.querySelector('.offcanvas.show, .offcanvas-backdrop'));
};
const launch = async (page, name) => {
  await page.locator('.app .tab-add').click();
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
  async 'dois toques em Lançar gravam uma vez só'(page) {
    await launch(page, 'Gastei');
    await sheet(page).locator('[name=amount]').fill('1234');
    await sheet(page).locator('[name=title]').fill('pão de queijo');
    await sheet(page).locator('[data-action=save]').dblclick();
    await page.locator('.sheet').waitFor({ state: 'detached' });
    const rows = page.locator('.list-row', { hasText: 'Pão de queijo' });
    await rows.first().waitFor();
    assert.equal(await rows.count(), 1);
  },
  async 'quem toca no nome enquanto a folha abre continua nele'(page) {
    await launch(page, 'Gastei');
    await sheet(page).locator('[name=title]').focus();
    await page.waitForTimeout(700);
    assert.equal(await page.evaluate(() => document.activeElement.name), 'title');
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
    const when = sheet(page).getByRole('group', { name: 'Quando' });
    await when.getByRole('button', { name: 'Outro dia' }).click();
    await sheet(page).getByRole('button', { name: '30 de dezembro' }).click();
    await sheet(page).locator('[data-action=save]').click();
    await sheet(page).getByText('Escolha hoje ou um dia que já passou.').waitFor();
    await when.getByRole('button', { name: 'Hoje' }).click();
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
  async 'fatura parcelada: a parcela fica em Falta resolver até ser paga'(page) {
    await open(page, 'Contas');
    await page.locator('.card-link').click();
    await page.getByRole('button', { name: 'Pagar fatura' }).click();
    await sheet(page).getByRole('button', { name: 'Parcelar' }).click();
    await sheet(page).locator('[name=installmentCents]').fill('7000');
    await save(page);
    await page.locator('#page').getByRole('link', { name: 'Contas' }).click();
    await open(page, 'Mês');
    const waiting = page.locator('.block', { has: page.getByRole('heading', { name: 'Falta resolver' }) });
    const bill = waiting.locator('.path-item', { hasText: 'Fatura parcelada (1/2)' });
    await bill.getByText('70,00').waitFor();
    await bill.getByRole('button', { name: 'Fatura parcelada (1/2)' }).last().click();
    await sheet(page).getByRole('button', { name: 'Paguei' }).click();
    await bill.waitFor({ state: 'detached' });
  },
  async 'cartão com crédito a favor não vira dívida ao mudar o nome'(page) {
    await open(page, 'Contas');
    await page.locator('.card-link').click();
    await page.getByRole('button', { name: 'Pagar fatura' }).click();
    await save(page);
    await page.locator('.list-row', { hasText: 'Tênis' }).click();
    await sheet(page).locator('[data-action=remove-next]').click();
    await page.locator('.option-confirm .btn-danger').click();
    await page.locator('.list-row', { hasText: 'Tênis' }).waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'Editar' }).click();
    assert.equal(await sheet(page).locator('[name=cents]').inputValue(), '', 'não deve nada');
    await sheet(page).locator('[name=name]').fill('Roxinho');
    await save(page);
    await page.locator('.bank-card', { hasText: 'Roxinho' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Pagar fatura' }).count(), 0);
  },
  async 'cartão em Contas mostra a fatura de outro mês, e abre nele'(page) {
    await open(page, 'Contas');
    const card = page.locator('.card-months');
    const before = await card.locator('.bank-card').innerText();
    await card.getByRole('button', { name: 'Próximo' }).click();
    assert.notEqual(await card.locator('.bank-card').innerText(), before);
    const month = (await card.locator('.month-nav').innerText()).replace('Atual', '').trim();
    await card.locator('.card-link').click();
    await page.getByRole('heading', { name: 'Fatura' }).waitFor();
    assert.ok((await page.locator('.page-title .month-nav').innerText()).includes(month));
    await page.locator('#page').getByRole('link', { name: 'Contas' }).click();
    await card.getByRole('button', { name: 'Voltar para atual' }).waitFor({ state: 'hidden' });
    assert.equal(await card.locator('.bank-card').innerText(), before);
  },
  async 'quem é MEI entra por Contas, e a página vira aba'(page) {
    await open(page, 'Contas');
    await page.locator('#page').getByRole('link', { name: 'Sou MEI' }).click();
    await page.getByRole('button', { name: 'Criar a conta' }).click();
    await sheet(page).locator('[name=name]').fill('Empresa');
    await save(page);
    await page.getByRole('heading', { name: 'DAS' }).waitFor();
    await open(page, 'Contas');
    assert.equal(await page.locator('#page').getByRole('link', { name: 'Sou MEI' }).count(), 0);
    await open(page, 'MEI');
  },
  async 'na fatura, o menu continua mostrando Finanças'(page) {
    await open(page, 'Contas');
    await page.locator('.card-link').click();
    await page.getByRole('heading', { name: 'Fatura' }).waitFor();
    assert.equal(await page.locator('.tab-bar > [aria-current]').innerText(), 'Finanças');
  },
  async 'cartão novo aparece em Contas'(page) {
    await open(page, 'Contas');
    await page.locator('[data-action=new-account]').click();
    await sheet(page).getByRole('button', { name: 'Cartão', exact: true }).click();
    await sheet(page).locator('[name=name]').fill('Roxinho');
    await sheet(page).locator('[name=closingDay]').fill('10');
    await save(page);
    await page.locator('.card-months', { hasText: 'Roxinho' }).locator('.bank-card').waitFor();
  },
  async 'a conta e o cartão mostram o logo do banco'(page) {
    await open(page, 'Contas');
    await page.locator('.list-row', { hasText: 'Conta do dia a dia' }).click();
    await page.locator('[data-action=edit-account]').click();
    await sheet(page).getByRole('combobox', { name: 'Banco' }).selectOption('Inter');
    await sheet(page).locator('.select-row .bank-logo').waitFor();
    await save(page);
    await page.locator('.account-card').getByRole('img', { name: 'Inter' }).waitFor();
    await page.locator('#page').getByRole('link', { name: 'Contas' }).click();
    const logos = page.locator('#page').getByRole('img', { name: 'Inter' });
    await logos.nth(1).waitFor();
    // Na conta e no cartão que ela paga, e o desenho carregou.
    assert.equal(await logos.count(), 2);
    assert.ok(await logos.evaluateAll((all) => all.every((img) => img.naturalWidth > 0)));
  },
  async 'conta fixa muda o valor'(page) {
    await open(page, 'Planos');
    await page.locator('.list-row', { hasText: 'Academia' }).click();
    await sheet(page).locator('[name=cents]').fill('12000');
    await save(page);
    await page.locator('.list-row', { hasText: 'Academia' }).getByText('120,00').waitFor();
  },
  async 'Planos mostra quanto falta no objetivo e o ícone do que se repete'(page) {
    await open(page, 'Planos');
    const goal = page.locator('.goal', { hasText: 'Viagem' });
    await goal.getByText(/faltam R\$\s600,00/).waitFor();
    assert.equal(await goal.locator('.goal-bar').evaluate((bar) => bar.style.getPropertyValue('--share')), '60%');
    assert.equal(await goal.locator('.goal-text .item-mark svg').count(), 1);
    await goal.getByRole('button', { name: 'Guardar em Viagem' }).click();
    await sheet(page).locator('[name=cents]').fill('10000');
    await save(page);
    await goal.getByText(/faltam R\$\s500,00/).waitFor();
    // Com a letra grande, a barra continua usando a largura da tela.
    const barShare = await goal.evaluate((row) => {
      document.documentElement.dataset.text = 'large';
      const share = row.querySelector('.goal-bar').offsetWidth / row.offsetWidth;
      delete document.documentElement.dataset.text;
      return share;
    });
    assert.ok(barShare > 0.5, `a barra ocupa ${barShare} da linha`);
    const monthly = page.locator('.block', { has: page.getByRole('heading', { name: 'Sai todo mês' }) });
    await monthly.locator('.list-row', { hasText: 'Academia' }).getByText('Dia 10').waitFor();
    assert.equal(await monthly.locator('.list-row .item-mark svg').count(), await monthly.locator('.list-row').count());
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
  async 'a lista de lançamentos segue o filtro que estava no mês'(page) {
    await open(page, 'Contas');
    await page.locator('[data-action=new-account]').click();
    await sheet(page).locator('[name=name]').fill('Loja');
    await sheet(page).getByText('É da empresa').click();
    await save(page);
    await open(page, 'Mês');
    await launch(page, 'Gastei');
    await sheet(page).locator('[name=amount]').fill('4000');
    await sheet(page).locator('[name=title]').fill('mercado da loja');
    await sheet(page).getByRole('group', { name: 'Pagou com' }).getByRole('button', { name: 'Loja' }).click();
    await save(page);
    await launch(page, 'Transferi');
    await sheet(page).locator('[name=amount]').fill('2500');
    await sheet(page).getByRole('group', { name: 'De' }).getByRole('button', { name: 'Loja' }).click();
    await save(page);

    const rows = page.locator('#page [data-action=entry] b');
    const filter = page.locator('.list-total');
    const seeAll = async () => {
      await page.getByRole('link', { name: 'Mês' }).first().click();
      await page.getByRole('button', { name: 'Ver todos' }).click();
      await page.getByRole('heading', { name: 'Lançamentos', level: 1 }).waitFor();
    };
    await page.getByRole('button', { name: 'Empresa', exact: true }).click();
    await open(page, 'Gastos');
    await page.locator('[data-action=category]', { hasText: 'Alimentação' }).click();
    await sheet(page).getByText('40,00').first().waitFor();
    await sheet(page).getByRole('button', { name: 'Ver os lançamentos' }).click();
    await filter.getByText('Alimentação · Empresa').waitFor();
    assert.deepEqual(await rows.allInnerTexts(), ['Mercado da loja']);

    await seeAll();
    await filter.getByText('Empresa', { exact: true }).waitFor();
    assert.deepEqual((await rows.allInnerTexts()).sort(), ['Mercado da loja', 'Transferência']);
    assert.equal(await page.getByRole('combobox', { name: 'Categoria de Transferência' }).count(), 0);
    await filter.getByRole('button', { name: 'Tirar o filtro Empresa' }).click();
    assert.equal(await filter.count(), 0);
    assert.ok((await rows.count()) > 2);

    await page.getByRole('link', { name: 'Mês' }).first().click();
    await page.getByRole('button', { name: 'Tudo', exact: true }).click();
    await open(page, 'Gastos');
    await page.locator('[data-action=category]', { hasText: 'Alimentação' }).click();
    await sheet(page).getByRole('button', { name: 'Ver os lançamentos' }).click();
    await filter.getByText('Alimentação', { exact: true }).waitFor();
    await seeAll();
    assert.equal(await filter.count(), 0, 'ver todos não fica com o filtro de antes');
  },
  async 'Mês mostra as categorias na barra e o ícone de cada linha'(page) {
    assert.ok((await page.locator('.month-summary .share-bar > *').count()) > 2, 'uma parte por categoria');
    for (const row of ['.latest .list-row:has(.num)', '.path.has-marks .path-item']) {
      const marks = page.locator(`${row} .item-mark:visible`);
      assert.ok((await page.locator(row).count()) > 0);
      assert.equal(await marks.count(), await page.locator(row).count(), row);
    }
  },
  async 'a categoria tem a mesma cor na janela dela e no lançamento'(page) {
    const colorOf = (query) =>
      page
        .locator(query)
        .first()
        .evaluate((node) => getComputedStyle(node).color);
    await open(page, 'Gastos');
    const color = await colorOf('.category-row .duo');
    const name = await page.locator('.category-row b').first().innerText();
    await page.locator('.category-row').first().click();
    await page.locator('.sheet .marked-title').waitFor();
    assert.equal(await colorOf('.sheet .marked-title .duo'), color);
    const bar = page.locator('.sheet .column-chart [aria-pressed=true] i');
    assert.equal(await bar.evaluate((node) => getComputedStyle(node).backgroundColor), color);
    await page.locator('.sheet [data-action=close-sheet]').click();
    await page.locator('.sheet').waitFor({ state: 'detached' });
    await page.locator('[data-action=open-add]:visible').first().click();
    await page.locator('.add-grid [data-name=Gasto]').click();
    await page.locator('.sheet .select-row:has(.select-mark) select').selectOption(name);
    await page.waitForFunction(
      (wanted) => getComputedStyle(document.querySelector('.sheet .select-mark .duo')).color === wanted,
      color,
    );
  },
  async 'Gastos diz quanto sai e quanto cada categoria pesa'(page) {
    await open(page, 'Gastos');
    const cents = (text) => Number(text.replace(/\D/g, ''));
    const total = cents(await page.locator('.amount .visually-hidden').innerText());
    const rows = await page.locator('.category-row').evaluateAll((all) =>
      all.map((row) => ({
        value: row.querySelector('.num').textContent,
        note: row.querySelector('small').textContent,
        hasIcon: Boolean(row.querySelector('.item-mark svg')),
      })),
    );
    assert.ok(rows.length > 2 && rows.every(({ hasIcon }) => hasIcon));
    assert.equal(
      rows.reduce((sum, { value }) => sum + cents(value), 0),
      total,
      'as categorias somam o total',
    );
    for (const { value, note } of rows)
      assert.equal(Number.parseInt(note, 10), Math.round((cents(value) / total) * 100), note);
    // Com a letra grande, a aba aberta não fica maior que as outras.
    const sizes = await page.evaluate(() => {
      document.documentElement.dataset.text = 'large';
      return [...document.querySelectorAll('.page-titles a')]
        .filter((link) => link.offsetWidth)
        .map((link) => getComputedStyle(link).fontSize);
    });
    assert.equal(new Set(sizes).size, 1);
  },
  async 'a busca por extrato abre a tela de trazer, e não a lista'(page) {
    await page.goto(`${new URL(page.url()).origin}/buscar?preview`);
    await page.locator('[name=search]').fill('ofx');
    await page.getByRole('link', { name: 'Trazer extrato' }).click();
    await page.getByRole('heading', { name: 'Trazer extrato' }).waitFor();
  },
  async 'no iPhone, o prazo do objetivo muda e sai quando o seletor fecha'(page) {
    await page.evaluate(() =>
      Object.defineProperty(navigator, 'userAgent', {
        value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)',
      }),
    );
    await open(page, 'Planos');
    const goal = page.locator('[data-action=goal]', { hasText: 'Viagem' });
    const deadline = sheet(page).locator('[name=deadline]');
    for (const day of ['2027-05-10', '']) {
      await goal.click();
      await deadline.fill(day);
      await save(page);
      await goal.click();
      assert.equal(await deadline.inputValue(), day);
      await save(page);
    }
  },
  async 'pelo teclado, nada fica escondido atrás do Salvar da folha'(page) {
    await page.locator('.list-row[data-action=entry]').first().click();
    await sheet(page).locator('[data-action=save]').waitFor();
    const remove = sheet(page).getByRole('button', { name: 'Apagar', exact: true });
    const isRemove = () => remove.evaluate((button) => button === document.activeElement);
    const hidden = [];
    for (let steps = 0; !(await isRemove()); steps++) {
      assert.ok(steps < 60, 'o teclado não chegou até Apagar');
      await page.keyboard.press('Tab');
      hidden.push(
        ...(await page.evaluate(() => {
          const { activeElement: at } = document;
          const foot = document.querySelector('.sheet.show .sheet-foot');
          const covered = at.getBoundingClientRect().bottom - foot.getBoundingClientRect().top;
          return covered > 1 && !foot.contains(at) ? [at.ariaLabel || at.textContent || at.name] : [];
        })),
      );
    }
    assert.deepEqual(hidden, []);
  },
  async 'nada passa da largura'(page, { width }) {
    for (const tab of ['', 'gastos', 'contas', 'planos', 'mei', 'lancamentos', 'fatura', 'trazer-extrato']) {
      await page.goto(`${new URL(page.url()).origin}/financas?preview${tab && `&tela=${tab}`}`);
      await page.locator('#page h1').waitFor();
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
        0,
        tab,
      );
    }
  },
};

runCases({ url: '/financas?preview', ready: '.amount', now: '2026-12-22T09:41:00', cases });
