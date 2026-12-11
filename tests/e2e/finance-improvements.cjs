const { chromium } = require('playwright');

const BASE = process.argv[2] || 'http://127.0.0.1:5173';
const results = [];
const check = (passed, name, detail = '') => {
  results.push(passed);
  console.log(`${passed ? 'OK   ' : 'FALHA'} — ${name}${detail ? ` (${detail})` : ''}`);
};
const swipe = async (page, locator, direction) => {
  await locator.evaluate((target, direction) => {
    const bounds = target.getBoundingClientRect();
    const startX = bounds.left + bounds.width / 2;
    const startY = bounds.top + bounds.height / 2;
    const pointer = (type, x) => new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: 73,
      pointerType: 'touch',
      isPrimary: true,
      clientX: x,
      clientY: startY,
    });
    target.dispatchEvent(pointer('pointerdown', startX));
    document.dispatchEvent(pointer('pointermove', startX + (direction === 'left' ? -120 : 120)));
    document.dispatchEvent(pointer('pointerup', startX + (direction === 'left' ? -120 : 120)));
  }, direction);
  await page.waitForTimeout(240);
};
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const openFinanceQuickActions = async () => {
    const menu = page.locator('#quick-actions-menu');
    if (await menu.isVisible()) return;
    await page.locator('.nav-quick-trigger:visible').first().click();
    await menu.waitFor({ state: 'visible' });
  };
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const selectAccount = async (accountId) => {
    const select = page.locator('#dlg [data-dlg="accountId"]');
    const options = await select.locator('option').evaluateAll((items) => items.map((option) => ({
      value: option.value,
      label: option.textContent.trim(),
    })));
    const optionName = options.find((option) => option.value === accountId)?.label;
    if (!optionName) throw new Error(`A conta ${accountId} não está disponível no formulário: ${JSON.stringify(options)}`);
    await page.getByRole('combobox', { name: 'Conta', exact: true }).click();
    await page.getByRole('option', { name: optionName, exact: true }).click();
  };
  // Contas e cartões abrem pelo "Ver tudo" do topo do Mês; Relatórios é uma subseção de Planejamento.
  const goToAccounts = async () => {
    const monthTab = page.locator('.fin-section-option[data-t="resumo"]');
    if (await monthTab.count()) await monthTab.click();
    await page.locator('.fin-wallet-head [data-action="fin-go"][data-t="contas"]').click();
    await page.locator('.finance-accounts-section').waitFor();
  };
  const goToReports = async () => {
    await page.locator('.fin-section-option[data-t="planejamento"]').click();
    await page.locator('#fin-plan-tab-relatorios').click();
  };
  const editInstallment = async (row, installmentLabel) => {
    await row.locator('[data-action="installment-open"]').click();
    await page.locator('#dlg .installment-summary-row')
      .filter({ hasText: installmentLabel }).click();
  };

  await page.goto(`${BASE}/?preview#financas`);
  await page.getByRole('tab', { name: 'Visão geral', exact: true }).waitFor();
  check(await page.evaluate(() => {
    const nav = document.querySelector('.topbar .nav').getBoundingClientRect();
    const control = document.querySelector('.header-actions .nav-quick-control');
    const trigger = document.querySelector('.header-actions .nav-quick-trigger');
    const triggerBounds = trigger?.getBoundingClientRect();
    return Math.abs(nav.bottom - innerHeight) <= 1
      && !!control
      && triggerBounds?.width >= 44 && triggerBounds.height >= 44
      && !document.querySelector('.finance-quick-control')
      && !document.querySelector('.finance-header-trigger')
      && !document.querySelector('.finance-fab-trigger')
      && !document.querySelector('.finance-actions-backdrop')
      && !document.querySelector('.fab-clearance');
  }), 'atalho de criação fica no cabeçalho, igual às outras telas, sem camada fixa nem botão flutuante duplicado');
  check(await page.locator('.fin-section-option').count() === 3
    && await page.getByRole('tab', { name: 'Visão geral', exact: true }).count() === 1
    && await page.getByRole('tab', { name: 'Movimentações', exact: true }).count() === 1
    && await page.getByRole('tab', { name: 'Planejamento', exact: true }).count() === 1,
  'navegação financeira agrupa as áreas em três seções claras');
  check(await page.locator('.finance-privacy-note').count() === 0,
    'aviso sobre conexão bancária fica na ajuda, fora da visão geral');
  await goToAccounts();
  check(await page.locator('.finance-privacy-note').count() === 0,
    'aviso bancário não se repete nas outras seções');
  check(await page.locator('.finance-account-option').count() === 2,
    'contas e cartões aparecem como subseções no mesmo grupo');
  await page.locator('.finance-account-option[data-t="cartoes"]').click();
  check(await page.locator('.finance-account-option[data-t="cartoes"]').getAttribute('aria-selected') === 'true'
    && await page.locator('#fin-account-panel').getAttribute('aria-labelledby') === 'fin-account-tab-cartoes',
  'subseção de cartões mantém estado e associação acessíveis');
  await page.locator('.finance-account-option[data-t="contas"]').click();
  await page.locator('.fin-section-option[data-t="planejamento"]').click();
  await page.locator('#fin-plan-tab-compromissos').click();
  check(await page.locator('.finance-installments').count() === 1
    && await page.locator('.finance-fixas').count() === 1,
  'planejamento reúne parcelas e lançamentos fixos');
  await page.locator('.fin-section-option[data-t="lancamentos"]').click();
  check(await page.locator('.fin-tools-actions [data-action="rec-list"]').count() === 0,
    'lançamentos não duplica o acesso à gestão de fixas do planejamento');
  await page.locator('.fin-section-option[data-t="planejamento"]').click();
  await page.locator('#fin-plan-tab-limites').click();
  const budgetText = await page.locator('.budget-list').textContent();
  check(/R\$\s?[\d.,]+ de R\$\s?[\d.,]+/.test(budgetText) && /restam|acima em/.test(budgetText),
    'limites comparam o gasto do mês com o limite e mostram quanto resta', budgetText.slice(0, 160));
  await page.locator('.fin-section-option[data-t="resumo"]').click();
  const recent = await page.locator('.finance-recent').textContent();
  const selectedMonth = await page.locator('.mnav .mlabel').textContent();
  await page.locator('.mnav [data-n="-1"]').click();
  const returnToCurrentMonth = page.getByRole('button', { name: 'Voltar para o mês atual', exact: true });
  check(await returnToCurrentMonth.isVisible() && await returnToCurrentMonth.textContent() === 'Hoje',
    'atalho visível para retornar ao mês atual');
  await page.setViewportSize({ width: 320, height: 844 });
  check(await page.locator('.mnav').evaluate((nav) => nav.scrollWidth <= nav.clientWidth),
    'atalho do mês atual cabe na navegação em largura de 320 px');
  await page.setViewportSize({ width: 390, height: 844 });
  await returnToCurrentMonth.click();
  check(await page.locator('.mnav .mlabel').textContent() === selectedMonth
    && await returnToCurrentMonth.count() === 0, 'atalho retorna ao mês atual e some quando não é necessário');
  check(!recent.includes('Mercado do mês'), 'resumo não mistura lançamentos dos meses anteriores');
  check(await page.locator('.fh-row .finance-summary-stat').count() === 3, 'visão geral mostra três indicadores principais');
  check(await page.locator('.finance-month-snapshot').count() === 1
    && await page.locator('.fin-hero .finance-summary-stat').count() === 0, 'saldo e indicadores mensais aparecem em blocos separados');
  check(await page.locator('.fh-row .finance-flow-track').count() === 2, 'resumo compara visualmente receitas e despesas');
  check(await page.locator('.finance-projection').textContent()
    .then((text) => text.includes('Estimativa até o fim do mês') && text.includes('não o saldo atual')),
  'visão geral identifica a projeção como estimativa separada do saldo real');
  check(await page.locator('.finance-projection-note summary').count() === 1
    && (await page.locator('.finance-projection-note').textContent()).includes('Compras futuras no cartão não entram'),
  'detalhe do cálculo da estimativa fica em "Como é calculada"');
  check(await page.locator('.fin-hero .finance-daily-room').count() === 1
    && await page.locator('.finance-upcoming').count() === 1,
  'visão geral mostra quanto cabe gastar por dia no topo e o bloco de vencimentos próximos');
  await goToReports();
  check(await page.locator('.finance-month-close').count() === 1
    && await page.locator('.finance-close-stats > div').count() === 6,
  'relatórios reúnem o fechamento detalhado do mês');
  check((await page.locator('.finance-month-close').textContent()).includes('Maior categoria de despesa')
    && (await page.locator('.finance-month-close').textContent()).includes('pagamento da fatura é uma transferência'),
  'fechamento identifica atenção por categoria e explica o tratamento do cartão');
  const visibilityToggle = page.locator('.finance-visibility-toggle');
  const initiallyHidden = await visibilityToggle.getAttribute('aria-pressed') === 'true';
  if (initiallyHidden) await visibilityToggle.click();
  const weekChart = page.locator('.finance-week-chart');
  const weekBars = weekChart.locator('.finance-week-chart-bar');
  check(await weekBars.count() === 7 && await weekChart.locator('.finance-week-chart-value').count() === 7,
    'gráfico mostra valores compactos acima das sete barras');
  check((await weekChart.locator('.sr').textContent()).includes('Despesas nos últimos 7 dias')
    && (await weekChart.locator('.sr').textContent()).includes('R$'),
  'gráfico mantém o resumo completo para leitores de tela');
  await page.setViewportSize({ width: 360, height: 844 });
  check(await weekChart.evaluate((chart) => {
    const bounds = chart.getBoundingClientRect();
    return bounds.left >= 0 && bounds.right <= innerWidth
      && chart.scrollWidth <= chart.clientWidth
      && [...chart.querySelectorAll('.finance-week-chart-value')]
        .every((label) => label.scrollWidth <= label.clientWidth);
  }), 'gráfico e valores cabem em telas de 360 px');
  await page.setViewportSize({ width: 390, height: 844 });
  await weekBars.first().click();
  const selectedBar = weekBars.first();
  const selectedLabel = await selectedBar.getAttribute('aria-label');
  const selectedAmount = selectedLabel.split(': ').slice(1).join(': ');
  check(await selectedBar.getAttribute('aria-pressed') === 'true'
    && await selectedBar.evaluate((bar) => bar.classList.contains('is-selected'))
    && (await weekChart.locator('.finance-week-chart-selected').textContent()).includes(selectedAmount),
  'toque destaca a barra e mostra o valor completo do dia');
  await visibilityToggle.click();
  check(await weekChart.locator('.finance-week-chart-value').evaluateAll((labels) => labels.every((label) => label.textContent.trim() === '••••'))
    && await weekBars.evaluateAll((bars) => bars.every((bar) => bar.getAttribute('aria-label').includes('valor oculto')
      && !bar.getAttribute('aria-label').includes('R$')))
    && (await weekChart.locator('.finance-week-chart-selected').textContent()).includes('••••')
    && (await weekChart.locator('.sr').textContent()).includes('valor oculto')
    && !(await weekChart.locator('.sr').textContent()).includes('R$'),
  'ocultar valores mascara rótulos, valores acessíveis e valor selecionado');
  await visibilityToggle.click();
  check((await weekChart.locator('.finance-week-chart-selected').textContent()).includes('R$')
    && await weekBars.first().getAttribute('aria-pressed') === 'true',
  'mostrar valores restaura o valor completo e preserva a barra selecionada');
  if (initiallyHidden) await visibilityToggle.click();
  await page.locator('[data-action="finance-trend-range"][data-v="month"]').click();
  check(await page.locator('.finance-week-chart-bar').count() === new Date().getDate()
    && await page.locator('.finance-week-chart-value').count() === 0
    && await page.locator('[data-action="finance-trend-range"][data-v="month"]').getAttribute('aria-pressed') === 'true',
  'gráfico alterna para o mês inteiro com uma barra por dia');
  await page.locator('[data-action="finance-trend-range"][data-v="7d"]').click();
  check(await page.locator('.finance-week-chart-bar').count() === 7
    && await page.locator('.finance-week-chart-value').count() === 7,
  'gráfico volta para os últimos 7 dias');
  await page.locator('.finance-month-close summary').click();
  await page.locator('.finance-month-close').getByRole('button', { name: 'Conferir pendências' }).click();
  check(await page.locator('.scroll-x button[data-action="fin-filter"][data-f="pendentes"]').getAttribute('aria-pressed') === 'true',
    'fechamento abre diretamente as pendências do mês');
  check(await page.locator('.mnav .mlabel').textContent() === selectedMonth, 'atalho do fechamento preserva o mês selecionado');
  await page.locator('.fin-section-option[data-t="resumo"]').click();
  await page.getByRole('button', { name: 'Ver receitas lançadas no mês' }).click();
  const revenueRows = await page.locator('#tx-results .fr').evaluateAll((rows) => rows.map((row) => row.querySelector('.amt')?.classList.contains('in') ?? false));
  check(await page.locator('.fin-section-option[data-t="lancamentos"]').getAttribute('aria-selected') === 'true', 'indicador de receitas abre Lançamentos');
  check(revenueRows.length > 0 && revenueRows.every(Boolean), 'indicador de receitas filtra apenas receitas do mês');
  check(await page.locator('.mnav .mlabel').textContent() === selectedMonth, 'atalho de receitas preserva o mês selecionado');
  await page.locator('.fin-section-option[data-t="resumo"]').click();
  for (const [label, expectedFilter] of [
    ['Ver despesas lançadas no mês', 'out'],
    ['Ver lançamentos do mês para conferir o resultado', 'todos'],
    ['Ver pendentes', 'pendentes'],
  ]) {
    await page.getByRole('button', { name: label }).click();
    check(await page.locator(`.scroll-x button[data-action="fin-filter"][data-f="${expectedFilter}"]`).getAttribute('aria-pressed') === 'true', `${label} aplica filtro ${expectedFilter}`);
    check(await page.locator('.mnav .mlabel').textContent() === selectedMonth, `${label} preserva o mês selecionado`);
    await page.locator('.fin-section-option[data-t="resumo"]').click();
  }
  check(await page.locator('.finance-upcoming-list > li').count() >= 1, 'bloco de vencimentos destaca os próximos compromissos pendentes');
  await openFinanceQuickActions();
  await page.locator('#quick-actions-menu').getByRole('button', { name: 'Despesa', exact: true }).click();
  check(await page.evaluate(() => (
    getComputedStyle(document.documentElement).backgroundColor
      === getComputedStyle(document.body).backgroundColor
  )), 'fundo do documento permanece aplicado enquanto a modal está aberta');
  await page.locator('#dlg [data-dlg="amount"]').fill('1,00');
  await page.locator('#dlg [data-dlg="desc"]').fill('Despesa futura de teste');
  const futureExpenseAccount = await page.locator('#dlg [data-dlg="accountId"]').inputValue();
  const futureMonthDate = new Date();
  futureMonthDate.setDate(1);
  futureMonthDate.setMonth(futureMonthDate.getMonth() + 1);
  futureMonthDate.setDate(15);
  await page.locator('#dlg [data-dlg="date"]').fill(`${futureMonthDate.getFullYear()}-${String(futureMonthDate.getMonth() + 1).padStart(2, '0')}-${String(futureMonthDate.getDate()).padStart(2, '0')}`);
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
  await goToReports();
  check(await page.locator('.finance-trend-empty').count() === 1,
    'compromissos futuros não viram evolução de despesas realizadas');
  await page.locator('.fin-section-option[data-t="lancamentos"]').click();
  await page.locator('input[data-change="fin-import"]').setInputFiles({
    name: 'revisao-duplicados.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from([
      'Data;Descrição;Valor',
      `${futureMonthDate.getFullYear()}-${String(futureMonthDate.getMonth() + 1).padStart(2, '0')}-${String(futureMonthDate.getDate()).padStart(2, '0')};Despesa futura de teste;-1,00`,
      `${futureMonthDate.getFullYear()}-${String(futureMonthDate.getMonth() + 1).padStart(2, '0')}-${String(futureMonthDate.getDate()).padStart(2, '0')};Compra diferente;-1,00`,
    ].join('\n')),
  });
  await page.locator('#dlg [data-dlg="accountId"]').selectOption(futureExpenseAccount);
  const duplicateRows = page.locator('#dlg input[data-dlg^="rows."]');
  check(await duplicateRows.count() === 2
    && !await duplicateRows.nth(0).isChecked()
    && await duplicateRows.nth(1).isChecked(),
  'importação desmarca provável duplicata com descrição equivalente e preserva compra diferente com mesmo valor');
  check((await page.locator('#dlg').textContent()).includes('descrições diferentes')
    && (await page.locator('#dlg').textContent()).includes('permanecem marcados'),
  'importação explica os casos semelhantes que exigem conferência');
  const importSummary = page.locator('#dlg [role="status"][aria-live="polite"]');
  check((await importSummary.textContent()).replace(/\u00a0/g, ' ').includes('Selecionados: 1')
    && (await importSummary.textContent()).replace(/\u00a0/g, ' ').includes('despesas R$ 1,00')
    && (await importSummary.textContent()).replace(/\u00a0/g, ' ').includes('receitas R$ 0,00'),
  'prévia soma despesas e receitas selecionadas em centavos');
  await duplicateRows.nth(1).uncheck();
  check((await importSummary.textContent()).includes('Selecionados: 0')
    && await page.locator('#dlg [data-action="imp-apply"]').isDisabled(),
  'resumo da importação atualiza ao desmarcar uma linha');
  await duplicateRows.nth(1).check();
  check((await importSummary.textContent()).includes('Selecionados: 1'),
    'resumo da importação atualiza ao marcar uma linha');
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  if (await page.getByRole('button', { name: 'Descartar alterações', exact: true }).count()) {
    await page.getByRole('button', { name: 'Descartar alterações', exact: true }).click();
  }
  await page.locator('.fin-section-option[data-t="resumo"]').click();
  await page.locator('.mnav [data-n="0"]').click();
  await goToReports();
  await page.locator('.finance-week-chart').waitFor();

  await page.locator('.fin-section-option[data-t="planejamento"]').click();
  await page.locator('#fin-plan-tab-compromissos').click();
  await page.locator('.finance-installments-empty-state [data-action="tx-new-installment"]').click();
  check(await page.locator('#dlg [data-dlg="repeat"]').inputValue() === 'parcel'
    && await page.locator('#dlg .finance-installment-fields').count() === 1,
  'atalho de parcelamento abre o formulário já configurado para parcelas');
  await page.setViewportSize({ width: 320, height: 844 });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth
    && document.querySelector('#dlg').scrollWidth <= document.querySelector('#dlg').clientWidth),
  'formulário de parcelamento cabe na largura de 320 px');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#dlg [data-dlg="amount"]').fill('10,01');
  await page.locator('#dlg [data-dlg="desc"]').fill('Série parcelada de teste');
  const nonCreditAccount = await page.locator('#dlg [data-dlg="accountId"] option').evaluateAll((options) => (
    options.find((option) => !/cartão|crédito/i.test(option.textContent))?.value
  ));
  await selectAccount(nonCreditAccount);
  const installmentDate = new Date();
  installmentDate.setDate(1);
  installmentDate.setMonth(installmentDate.getMonth() + 2);
  installmentDate.setDate(new Date(installmentDate.getFullYear(), installmentDate.getMonth() + 1, 0).getDate());
  const currentInstallmentDate = `${installmentDate.getFullYear()}-${String(installmentDate.getMonth() + 1).padStart(2, '0')}-${String(installmentDate.getDate()).padStart(2, '0')}`;
  await page.locator('#dlg [data-dlg="date"]').fill(currentInstallmentDate);
  check(await page.locator('#dlg [data-dlg="currentInstallment"]').count() === 1, 'parcelamento permite informar a parcela atual');
  check((await page.locator('#dlg').textContent()).includes('A data do lançamento acima corresponde à parcela atual')
    && (await page.locator('#dlg').textContent()).includes('Valor total da compra'),
  'formulário explica a data da parcela atual e como informar o valor');
  check(await page.locator('#dlg [data-dlg="times"]').getAttribute('max') === '60', 'parcelamento mantém limite de 60 parcelas');
  check(await page.locator('#dlg [data-dlg="interest"]').count() === 1, 'parcelamento permite informar juros da parcela atual');
  await page.locator('#dlg [data-dlg="interest"]').fill('0,10');
  await page.locator('#dlg [data-dlg="currentInstallment"]').fill('11');
  await page.locator('#dlg [data-dlg="times"]').fill('10');
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
  check(await page.locator('#dlg [data-dlg="currentInstallment"]').count() === 1, 'parcelamento rejeita parcela atual maior que o total');
  await page.locator('#dlg [data-dlg="currentInstallment"]').fill('3');
  await page.locator('#dlg [data-dlg="interest"]').fill('1,50');
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
  check(await page.locator('#dlg [data-dlg="interest"]').count() === 1, 'juros maiores que o valor individual da parcela são rejeitados');
  await page.locator('#dlg [data-dlg="interest"]').fill('0,10');
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
  const installmentPlan = page.locator('.finance-installment-plan').filter({
    hasText: 'Série parcelada de teste',
  });
  check(await installmentPlan.count() === 1,
    'planejamento mostra a compra parcelada mesmo fora da lista do mês');
  check(await installmentPlan.textContent()
    .then((text) => text.includes('Série parcelada de teste')
      && text.includes('8 parcelas restantes')
      && text.includes('8,00')),
  'atalho financeiro mostra quantidade, valor restante e término da série');
  await installmentPlan.click();
  check(await page.locator('#dlg').textContent()
    .then((text) => text.includes('Última parcela') && text.includes('Valor restante')),
  'atalho no resumo abre os detalhes das parcelas');
  await page.locator('#dlg .dlg-foot [data-action="dlg-close"]').click();
  await page.locator('.fin-section-option[data-t="lancamentos"]').click();
  await page.locator('.mnav [data-n="-1"]').click();
  await page.locator('.mnav [data-n="-1"]').click();
  const earlierInstallments = await page.locator('#tx-results .fr .ttl').allTextContents();
  await page.locator('.mnav [data-n="1"]').click();
  const immediatelyEarlierInstallments = await page.locator('#tx-results .fr .ttl').allTextContents();
  await page.locator('.mnav [data-n="1"]').click();
  const generatedInstallments = [];
  for (let offset = 0; offset < 8; offset++) {
    const rows = await page.locator('#tx-results .fr').evaluateAll((items) => items.map((item) => ({
      title: item.querySelector('.ttl')?.textContent?.trim(),
      amount: item.querySelector('.amt')?.textContent?.trim(),
    })));
    generatedInstallments.push(rows.find((row) => row.title === `Série parcelada de teste (${offset + 3}/10)`));
    if (offset < 7) await page.locator('.mnav [data-n="1"]').click();
  }
  check(!earlierInstallments.some((title) => title.startsWith('Série parcelada de teste'))
    && !immediatelyEarlierInstallments.some((title) => title.startsWith('Série parcelada de teste')), 'parcelamento não cria parcelas anteriores à atual');
  check(generatedInstallments.every((row) => row?.amount.includes('1,00')), '3/10 a 10/10 são criadas mensalmente com a divisão correta dos centavos');
  check(await page.locator('#tx-results .fr').filter({ hasText: 'Série parcelada de teste (10/10)' }).locator('.meta2').textContent()
    .then((text) => text.includes('Sem juros')), 'parcelas seguintes podem ser explicitamente sem juros');
  for (let month = 0; month < 6; month++) await page.locator('.mnav [data-n="-1"]').click();
  await page.locator('#tx-results .fr').filter({ hasText: 'Série parcelada de teste (4/10)' }).locator('[data-action="installment-open"]').click();
  const installmentSummary = await page.locator('#dlg').textContent();
  check(installmentSummary.includes('Compra parcelada')
    && installmentSummary.includes('Última parcela')
    && installmentSummary.includes('Valor restante')
    && installmentSummary.includes('10 de 10'),
  'resumo da compra mostra o fim da série e o valor das parcelas ainda pendentes',
  installmentSummary);
  check(await page.locator('#dlg .installment-summary-stats > div').filter({ hasText: 'Parcelas restantes' })
    .locator('dd').textContent().then((count) => count.trim() === '8'),
  'resumo calcula a quantidade de parcelas ainda não pagas',
  await page.locator('#dlg .installment-summary-stats > div').filter({ hasText: 'Parcelas restantes' })
    .locator('dd').textContent());
  check(await page.locator('#dlg .installment-summary-stats > div').filter({ hasText: 'Valor restante' })
    .locator('dd').textContent().then((amount) => amount.includes('8,00')),
  'valor restante é exibido em reais com base nas parcelas pendentes');
  check(await page.locator('#dlg .installment-summary-row').count() === 8,
    'resumo lista as parcelas existentes e permite editar cada uma');
  check(await page.locator('#dlg .installment-summary-row[aria-current="step"]')
    .textContent().then((text) => text.includes('Parcela 4 de 10')),
  'modal destaca a parcela que foi selecionada');
  await page.setViewportSize({ width: 320, height: 844 });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth
    && document.querySelector('#dlg').scrollWidth <= document.querySelector('#dlg').clientWidth),
  'modal parcelado não cria overflow horizontal em 320 px');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#dlg .dlg-foot [data-action="dlg-close"]').click();
  const installmentRow = page.locator('#tx-results .fr').filter({ hasText: 'Série parcelada de teste (4/10)' });
  await swipe(page, installmentRow.locator('.fr-main'), 'left');
  await page.locator('#dlg .finance-series-delete-option').first().waitFor({ state: 'visible' });
  const seriesDeleteOptions = page.locator('#dlg .finance-series-delete-option');
  const seriesDeleteDetails = {
    count: await seriesDeleteOptions.count(),
    display: await seriesDeleteOptions.first().evaluate((button) => getComputedStyle(button).display).catch(() => ''),
    text: await page.locator('#dlg').textContent(),
  };
  check(seriesDeleteDetails.count === 3 && seriesDeleteDetails.display === 'flex'
    && seriesDeleteDetails.text.includes('Esta série tem 8 lançamentos'),
  'exclusão da série mostra opções com estilo e quantidades legíveis');
  await page.locator('#dlg .dlg-foot [data-action="dlg-close"]').click();
  await editInstallment(
    page.locator('#tx-results .fr').filter({ hasText: 'Série parcelada de teste (4/10)' }),
    '4 de 10',
  );
  await page.locator('#dlg [data-dlg="interest"]').fill('999,00');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  check(await page.locator('#dlg [data-dlg="interest"]').count() === 1, 'juros acima do valor da parcela são rejeitados');
  await page.locator('#dlg [data-dlg="interest"]').fill('0,25');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  const editedInstallment = page.locator('#tx-results .fr').filter({ hasText: 'Série parcelada de teste (4/10)' });
  const editedInstallmentMeta = await editedInstallment.locator('.meta2').textContent();
  const hasEditedInterest = editedInstallmentMeta.includes('0,25');
  check(hasEditedInterest, 'juros podem ser ajustados em cada parcela', hasEditedInterest ? '' : editedInstallmentMeta);
  await page.locator('.scroll-x button[data-action="fin-filter"][data-f="todos"]').evaluate((button) => button.click());
  await editInstallment(editedInstallment, '4 de 10');
  await page.getByRole('button', { name: 'Antecipar parcelas' }).click();
  check(await page.locator('#dlg input[data-advance-id]').count() > 0, 'antecipação permite selecionar parcelas futuras');
  await page.locator('#dlg input[data-advance-id]').first().check();
  await page.getByRole('button', { name: 'Confirmar antecipação' }).click();
  const anticipationToast = await page.locator('.toast-message').textContent().catch(() => '');
  const anticipatedInstallment = page.locator('#tx-results .fr').filter({ hasText: 'Série parcelada de teste (4/10)' });
  const anticipatedInstallmentMeta = await anticipatedInstallment.locator('.meta2').textContent();
  const accountAnticipationApplied = anticipatedInstallmentMeta.includes('Antecipada em') && anticipatedInstallmentMeta.includes('pago em');
  check(accountAnticipationApplied, 'antecipar parcela de conta registra pagamento sem deslocar o mês',
    accountAnticipationApplied ? '' : `${anticipatedInstallmentMeta}; aviso: ${anticipationToast}`);
  await page.locator('.mnav [data-n="0"]').click();

  await openFinanceQuickActions();
  await page.locator('#quick-actions-menu').getByRole('button', { name: 'Despesa', exact: true }).click();
  await page.locator('#dlg [data-dlg="amount"]').fill('60,00');
  await page.locator('#dlg [data-dlg="desc"]').fill('Série de cartão antecipável');
  const creditAccount = await page.locator('#dlg [data-dlg="accountId"] option').evaluateAll((options) => (
    options.find((option) => /cartão|crédito/i.test(option.textContent))?.value
  ));
  await selectAccount(creditAccount);
  await page.locator('#dlg [data-dlg="date"]').fill(currentInstallmentDate);
  await page.locator('#dlg [data-dlg="repeat"]').selectOption('parcel');
  await page.locator('#dlg [data-dlg="times"]').fill('3');
  await page.locator('#dlg [data-dlg="interest"]').fill('0,50');
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
  await page.locator('.fin-section-option[data-t="lancamentos"]').click();
  await page.locator('.scroll-x button[data-action="fin-filter"][data-f="todos"]').evaluate((button) => button.click());
  const cardInstallment = page.locator('#tx-results .fr').filter({ hasText: 'Série de cartão antecipável (1/3)' });
  const cardRowExists = await cardInstallment.count() === 1;
  const cardRows = await page.locator('#tx-results .fr .ttl').allTextContents();
  check(cardRowExists, 'compra parcelada no cartão cria a primeira parcela',
    cardRowExists ? '' : `${cardRows.join(' | ')}; aviso: ${await page.locator('.toast-message').textContent().catch(() => '')}`);
  if (cardRowExists) {
    const originalCardMonth = await page.locator('.mnav .mlabel').textContent();
    const originalCardDateHeader = await cardInstallment.evaluate((row) => row.closest('.grp')?.querySelector('.gh')?.textContent);
    check(await cardInstallment.locator('.meta2').textContent().then((text) => text.includes('0,50')), 'juros da parcela de cartão aparecem sem alterar o valor da parcela');
    await cardInstallment.locator('[data-action="installment-open"]').click();
    check(await page.locator('#dlg').textContent()
      .then((text) => text.includes('O pagamento da fatura é separado.')),
    'resumo do cartão esclarece que as parcelas não quitam a fatura');
    await page.locator('#dlg .dlg-foot [data-action="dlg-close"]').click();
    await editInstallment(cardInstallment, '1 de 3');
    await page.getByRole('button', { name: 'Antecipar parcelas' }).click();
    const cardAnticipationDialog = page.locator('#dlg');
    check(await cardAnticipationDialog.locator('input[data-advance-id]').count() === 3
      && await cardAnticipationDialog.textContent().then((text) => text.includes('sem criar pagamento nem alterar saldos')), 'cartão oferece antecipação sem criar pagamento ou alterar saldos');
    check(await cardAnticipationDialog.locator('.dlg').evaluate((dialog) => {
      const bounds = dialog.getBoundingClientRect();
      return bounds.left >= 0 && bounds.right <= innerWidth;
    }), 'diálogo de antecipação cabe na largura móvel');
    await cardAnticipationDialog.locator('input[data-advance-id]').first().check();
    await page.getByRole('button', { name: 'Confirmar antecipação' }).click();
    const annotatedCardInstallment = page.locator('#tx-results .fr').filter({ hasText: 'Série de cartão antecipável (1/3)' });
    const cardAnticipationApplied = await annotatedCardInstallment.locator('.meta2').textContent().then((text) => text.includes('Antecipada em'))
      && await page.locator('.mnav .mlabel').textContent() === originalCardMonth
      && await annotatedCardInstallment.evaluate((row) => row.closest('.grp')?.querySelector('.gh')?.textContent) === originalCardDateHeader
      && await annotatedCardInstallment.locator('.amt').textContent().then((text) => text.includes('20,00'));
    check(cardAnticipationApplied, 'antecipação no cartão preserva mês, data e valor originais');
    await page.locator('.mnav [data-n="0"]').click();
  }

  await goToAccounts();
  await page.locator('.finance-account-option[data-t="cartoes"]').click();
  const invoicePayButton = page.locator('button[data-action="pay-inv"]').first();
  const invoiceCardId = await invoicePayButton.getAttribute('data-id');
  await invoicePayButton.click();
  await page.locator('#dlg [data-dlg="mode"]').selectOption('installments');
  const invoiceSourceId = await page.locator('#dlg [data-dlg="from"]').inputValue();
  await page.locator('#dlg [data-dlg="amount"]').fill('12,01');
  await page.locator('#dlg [data-dlg="times"]').fill('3');
  await page.locator('#dlg [data-dlg="interest"]').fill('1,00');
  const firstInvoiceDue = await page.locator('#dlg [data-dlg="firstDueDate"]').inputValue();
  check(firstInvoiceDue >= await page.locator('#dlg [data-dlg="firstDueDate"]').getAttribute('min'), 'parcelamento sugere um vencimento futuro');
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.getByRole('button', { name: 'Descartar alterações', exact: true }).click();
  await goToAccounts();
  await page.locator('.finance-account-option[data-t="contas"]').click();
  const accountBalanceText = async () => {
    const balance = page.locator(`.acc[data-id="${invoiceSourceId}"] b`);
    if (!await balance.count()) {
      const state = await page.evaluate(() => ({
        activeTab: document.querySelector('.fin-section-option[aria-pressed="true"]')?.dataset.t,
        accounts: [...document.querySelectorAll('.acc')].map((account) => ({
          id: account.dataset.id,
          label: account.getAttribute('aria-label'),
        })),
        accountSection: document.querySelector('.fin-section-content')?.innerText,
      }));
      throw new Error(`Conta de origem ${invoiceSourceId} não está na lista: ${JSON.stringify(state)}`);
    }
    return balance.textContent();
  };
  const balanceBeforeInvoicePlan = await accountBalanceText();

  await goToAccounts();
  await page.locator('.finance-account-option[data-t="cartoes"]').click();
  await page.locator(`button[data-action="pay-inv"][data-id="${invoiceCardId}"]`).click();
  await page.locator('#dlg [data-dlg="mode"]').selectOption('installments');
  await page.locator('#dlg [data-dlg="amount"]').fill('12,01');
  await page.locator('#dlg [data-dlg="times"]').fill('3');
  await page.locator('#dlg [data-dlg="interest"]').fill('1,00');
  await page.locator('#dlg [data-dlg="firstDueDate"]').fill(firstInvoiceDue);
  check(await page.locator('#dlg').textContent().then((text) => text.includes('R$ 15,01')),
    'prévia soma os juros de cada parcela ao principal');
  await page.getByRole('button', { name: 'Programar parcelas' }).click();
  check((await page.locator('.toast-message').textContent()).includes('saldo da conta não foi alterado'),
    'programar fatura informa que não houve débito imediato');
  check(await page.locator('button[data-action="pay-inv"]').first().locator('xpath=ancestor::li').textContent()
    .then((text) => text.includes('3 parcelas de fatura programadas') && text.includes('R$ 15,01')),
    'cartão mostra a quantidade e o total das parcelas futuras');
  await goToAccounts();
  await page.locator('.finance-account-option[data-t="contas"]').click();
  const balanceAfterPlan = await accountBalanceText();
  check(balanceAfterPlan === balanceBeforeInvoicePlan, 'programar parcelas não reduz o saldo da conta de origem');

  await page.locator('.fin-section-option[data-t="lancamentos"]').click();
  await page.locator('.scroll-x button[data-action="fin-filter"][data-f="pendentes"]').evaluate((button) => button.click());
  const invoicePlanRow = page.locator('#tx-results .fr').filter({ hasText: 'Fatura parcelada (1/3)' });
  check(await invoicePlanRow.count() === 1
    && await invoicePlanRow.locator('.amt').textContent().then((text) => text.includes('5,01'))
    && await invoicePlanRow.locator('.meta2').textContent().then((text) => text.includes('Juros') && text.includes('1,00'))
    && await invoicePlanRow.locator('[data-action="tx-paid"]').getAttribute('aria-checked') === 'false',
  'cada parcela aparece como transferência pendente com principal e juros discriminados');
  await invoicePlanRow.locator('[data-action="tx-paid"]').click();
  await page.locator('.scroll-x button[data-action="fin-filter"][data-f="todos"]').evaluate((button) => button.click());
  check(await invoicePlanRow.locator('[data-action="tx-paid"]').getAttribute('aria-checked') === 'true',
    'parcela futura da fatura pode ser marcada como paga');
  await goToAccounts();
  await page.locator('.finance-account-option[data-t="contas"]').click();
  const balanceAfterFirstInstallment = await accountBalanceText();
  check(balanceAfterFirstInstallment !== balanceAfterPlan, 'marcar uma parcela como paga atualiza o saldo da conta de origem');
  await goToAccounts();
  await page.locator('.finance-account-option[data-t="cartoes"]').click();
  check(await page.locator('button[data-action="pay-inv"]').first().locator('xpath=ancestor::li').textContent()
    .then((text) => text.includes('2 parcelas de fatura programadas') && text.includes('R$ 10,00')),
    'pagamento de uma parcela atualiza o total programado restante');

  await openFinanceQuickActions();
  await page.locator('#quick-actions-menu').getByRole('button', { name: 'Despesa', exact: true }).click();
  await page.locator('#dlg [data-dlg="amount"]').fill('25,50');
  await page.locator('#dlg [data-dlg="desc"]').fill('Parcela com valor informado');
  await selectAccount(nonCreditAccount);
  await page.locator('#dlg [data-dlg="date"]').fill(currentInstallmentDate);
  await page.locator('#dlg [data-dlg="repeat"]').selectOption('parcel');
  check(await page.locator('#dlg [data-dlg="installmentAmountMode"]').count() === 1, 'parcelamento permite informar o valor de cada parcela');
  await page.locator('#dlg [data-dlg="installmentAmountMode"]').selectOption('installment');
  await page.locator('#dlg [data-dlg="currentInstallment"]').fill('3');
  await page.locator('#dlg [data-dlg="times"]').fill('10');
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
  await page.locator('.fin-section-option[data-t="lancamentos"]').click();
  const enteredInstallment = page.locator('#tx-results .fr').filter({ hasText: 'Parcela com valor informado (3/10)' });
  check(await enteredInstallment.locator('.amt').textContent().then((amount) => amount.includes('25,50')), '3/10 usa o valor informado para cada parcela');
  await page.locator('.fin-section-option[data-t="resumo"]').click();

  await openFinanceQuickActions();
  const quickMenu = page.locator('#quick-actions-menu');
  await quickMenu.getByRole('button', { name: 'Despesa cartão', exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.activeElement?.matches('.nav-quick-trigger'));
  check(await quickMenu.isHidden(), 'Esc fecha as ações rápidas e devolve o foco ao botão do header');
  await openFinanceQuickActions();
  check(await quickMenu.getByRole('button', { name: 'Transferência entre suas contas', exact: true }).count() === 1, 'ações rápidas oferecem transferência');
  check(await quickMenu.getByRole('button', { name: 'Receita', exact: true }).count() === 1, 'ações rápidas oferecem receita');
  check(await quickMenu.getByRole('button', { name: 'Despesa', exact: true }).count() === 1, 'ações rápidas oferecem despesa');
  await quickMenu.getByRole('button', { name: 'Despesa cartão', exact: true }).click();
  const selectedCard = await page.locator('#dlg [data-dlg="accountId"] option:checked').textContent();
  check(/cartão|crédito/i.test(selectedCard), 'despesa de cartão seleciona uma conta de crédito');
  check(await page.locator('#dlg [data-action="tx-save-and-another"]').count() === 1,
    'despesa de cartão oferece continuar e salvar');
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await openFinanceQuickActions();
  await quickMenu.getByRole('button', { name: 'Transferência entre suas contas', exact: true }).click();
  check(await page.locator('#dlg [data-dlg="toAccountId"]').count() === 1, 'atalho de transferência abre origem e destino');
  check(await page.locator('#dlg [data-action="tx-save-and-another"]').count() === 1,
    'transferência oferece continuar e salvar');
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await openFinanceQuickActions();
  await quickMenu.getByRole('button', { name: 'Receita', exact: true }).click();
  check(await page.locator('.finance-transaction-type button[data-k="in"]').getAttribute('aria-pressed') === 'true', 'atalho de receita abre o tipo correto');
  check(await page.locator('#dlg [data-action="tx-save-and-another"]').count() === 1,
    'receita oferece continuar e salvar');
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await openFinanceQuickActions();
  await quickMenu.getByRole('button', { name: 'Despesa', exact: true }).click();
  check(await page.locator('#dlg [data-action="tx-save-and-another"]').count() === 1,
    'despesa oferece continuar e salvar');
  await page.locator('#dlg [data-dlg="settledDate"]').waitFor();
  const recentAccountOptions = await page.locator('#dlg [data-dlg="accountId"] option').evaluateAll((options) => options.map((option) => option.value));
  const recentCategoryOptions = await page.locator('#dlg [data-dlg="category"] option').evaluateAll((options) => options.map((option) => option.value));
  await page.locator('#dlg [data-dlg="amount"]').fill('12,34');
  await page.locator('#dlg [data-dlg="desc"]').fill('Despesa com categoria rápida');
  check(await page.locator('#dlg [data-dlg="category"] option[data-icon][data-color]').count() >= recentCategoryOptions.length - 1,
    'categorias do lançamento incluem metadados visuais de ícone e cor');
  const categorySelect = page.locator('#dlg [data-dlg="category"]');
  const subcategorySelect = page.locator('#dlg [data-dlg="subcategory"]');
  const chooseFinanceOption = async (field, label) => {
    await page.locator(`#dlg .ds-select:has(> select[data-dlg="${field}"]) .ds-select__trigger`).click();
    await page.getByRole('option', { name: label, exact: true }).click();
  };
  await chooseFinanceOption('category', 'Saúde');
  const healthSubcategories = await subcategorySelect.locator('option').evaluateAll((options) => options.map((option) => option.value));
  check(healthSubcategories.includes('Consultas') && healthSubcategories.includes('Medicamentos')
    && !healthSubcategories.includes('Combustível'),
  'subcategorias prontas dependem da categoria pai selecionada');
  const healthSubcategoryStyles = await subcategorySelect.locator('option[data-icon][data-color]').evaluateAll((options) => options.map((option) => ({
    icon: option.dataset.icon,
    color: option.dataset.color,
  })));
  check(healthSubcategoryStyles.length >= 4
    && new Set(healthSubcategoryStyles.map(({ icon }) => icon)).size > 1
    && new Set(healthSubcategoryStyles.map(({ color }) => color)).size > 1,
  'subcategorias prontas têm ícones e cores próprios');
  const subcategoryTrigger = page.locator('#dlg .ds-select:has(> select[data-dlg="subcategory"]) .ds-select__trigger');
  await subcategoryTrigger.click();
  check(await page.locator('.ds-select__menu .ds-select__category-icon').count() >= 4,
    'subcategorias apresentam ícones na lista de opções');
  await page.keyboard.press('Escape');
  await chooseFinanceOption('subcategory', 'Criar subcategoria…');
  check((await page.locator('#dlg h2').textContent()).includes('Nova subcategoria')
    && await page.locator('#dlg [data-dlg="parent"]').inputValue() === 'Saúde',
  'criação de subcategoria abre com a categoria pai já definida');
  await page.locator('#dlg [data-dlg="name"]').fill('Terapias de teste');
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
  check(await categorySelect.inputValue() === 'Saúde'
    && await subcategorySelect.inputValue() === 'Terapias de teste',
  'subcategoria criada fica selecionada no lançamento sem mudar seu pai');
  await chooseFinanceOption('category', 'Transporte');
  const transportSubcategories = await subcategorySelect.locator('option').evaluateAll((options) => options.map((option) => option.value));
  check(transportSubcategories.includes('Combustível')
    && !transportSubcategories.includes('Terapias de teste'),
  'subcategoria personalizada não aparece em outra categoria pai');
  await chooseFinanceOption('category', 'Saúde');
  const categoryTrigger = page.locator('#dlg .ds-select:has(> select[data-dlg="category"]) .ds-select__trigger');
  await categoryTrigger.click();
  check(await page.locator('#dlg > .ds-select__menu .ds-select__option .ds-select__category-icon').count() >= recentCategoryOptions.length - 1,
    'lista aberta de categorias exibe os respectivos ícones');
  await page.keyboard.press('Escape');
  check(await categoryTrigger.locator('.ds-select__category-icon').count() === 1,
    'categoria selecionada mantém ícone visível no campo');
  const selectedBeforeCategoryCancel = await page.locator('#dlg [data-dlg="category"]').inputValue();
  await categoryTrigger.click();
  await page.getByRole('option', { name: 'Criar nova categoria…' }).click();
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  check(await page.locator('#dlg [data-dlg="category"]').inputValue() === selectedBeforeCategoryCancel,
    'cancelar nova categoria retorna ao lançamento sem alterar a seleção');
  await categoryTrigger.click();
  await page.getByRole('option', { name: 'Criar nova categoria…' }).click();
  check(await page.locator('#dlg h2').textContent().then((text) => text.includes('Nova categoria de despesa')),
    'criar categoria em lançamento abre um modal dedicado');
  check(await page.locator('#dlg .dlg').evaluate((dialog) => {
    const bounds = dialog.getBoundingClientRect();
    return bounds.left >= 0 && bounds.right <= innerWidth && bounds.top >= 0 && bounds.bottom <= innerHeight;
  }), 'modal de nova categoria cabe na largura móvel');
  await page.locator('#dlg [data-dlg="name"]').fill('Veterinário rápido');
  await page.locator('#dlg .category-icon-picker [data-dlg="icon"][value="heart"]').check();
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
  check(await page.locator('#dlg [data-dlg="category"]').inputValue() === 'Veterinário rápido',
    'categoria criada no modal volta selecionada no lançamento');
  check(await page.locator('#dlg [data-dlg="amount"]').inputValue() === '12,34'
    && await page.locator('#dlg [data-dlg="desc"]').inputValue() === 'Despesa com categoria rápida',
  'modal preserva o rascunho do lançamento');
  if (recentAccountOptions.length > 1) {
    const selectedAccount = await page.locator('#dlg [data-dlg="accountId"]').inputValue();
    await selectAccount(recentAccountOptions.find((value) => value !== selectedAccount));
  }
  if (recentCategoryOptions.length > 1) {
    const selectedCategory = await page.locator('#dlg [data-dlg="category"]').inputValue();
    await page.locator('#dlg [data-dlg="category"]').selectOption(recentCategoryOptions.find((value) => value !== selectedCategory));
  }
  const latestAccount = await page.locator('#dlg [data-dlg="accountId"]').inputValue();
  const latestCategory = await page.locator('#dlg [data-dlg="category"]').inputValue();
  check(await page.locator('#dlgform .finance-form-section').count() >= 3, 'formulário organiza campos em seções');
  const toggleLayout = await page.locator('#dlg .tx-settlement-toggle').evaluate((toggle) => {
    const checkbox = toggle.querySelector('input').getBoundingClientRect();
    const copy = toggle.querySelector('.tx-settlement-toggle-copy').getBoundingClientRect();
    return checkbox.right <= copy.left && Math.abs(checkbox.top - copy.top) < 4;
  });
  check(toggleLayout, 'checkbox de pagamento fica alinhado ao texto explicativo');
  const settlementLayout = await page.locator('#dlg [data-dlg="settledDate"]').evaluate((input) => {
    const field = input.closest('.f');
    const helper = field.nextElementSibling;
    return getComputedStyle(field).gridColumn === '1 / -1'
      && getComputedStyle(helper).gridColumn === '1 / -1'
      && helper.getBoundingClientRect().top >= field.getBoundingClientRect().bottom;
  });
  check(settlementLayout, 'data de pagamento e explicação ocupam linhas próprias em celular');
  await page.setViewportSize({ width: 560, height: 800 });
  const desktopToggleLayout = await page.locator('#dlg .tx-settlement-toggle').evaluate((toggle) => {
    const checkbox = toggle.querySelector('input').getBoundingClientRect();
    const copy = toggle.querySelector('.tx-settlement-toggle-copy').getBoundingClientRect();
    return checkbox.right <= copy.left && Math.abs(checkbox.top - copy.top) < 4;
  });
  check(desktopToggleLayout, 'checkbox de pagamento fica alinhado ao texto em desktop');
  const desktopSettlementLayout = await page.locator('#dlg [data-dlg="settledDate"]').evaluate((input) => {
    const field = input.closest('.f');
    const helper = field.nextElementSibling;
    return getComputedStyle(field).gridColumn === '1 / -1'
      && getComputedStyle(helper).gridColumn === '1 / -1'
      && helper.getBoundingClientRect().top >= field.getBoundingClientRect().bottom;
  });
  check(desktopSettlementLayout, 'data de pagamento e explicação ocupam linhas próprias em desktop');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#dlg [data-dlg="amount"]').fill('9,90');
  await page.locator('#dlg [data-dlg="desc"]').fill('iCloud');
  await page.locator('#dlg [data-dlg="repeat"]').selectOption('fixed');
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
  const recentFixedCount = await page.locator('.finance-recent .ttl').filter({ hasText: /^icloud$/i }).count();
  check(recentFixedCount === 1, 'fixa criada aparece uma vez no resumo, sem meses futuros', String(recentFixedCount));
  const fixedTitle = page.locator('.finance-recent .ttl').filter({ hasText: /^icloud$/i });
  const fixedRow = fixedTitle.locator('xpath=ancestor::li');
  const fixedInitiallyPending = await fixedRow.evaluate((row) => row.classList.contains('pend'));
  await swipe(page, fixedRow.locator('.fr-main'), 'right');
  check(await fixedRow.count() === 1
    && await fixedRow.evaluate((row) => row.classList.contains('pend')) === fixedInitiallyPending,
  'deslizar à direita não altera o status financeiro');
  await swipe(page, fixedRow.locator('.fr-main'), 'left');
  await page.locator('#toast').getByRole('button', { name: 'Desfazer' }).waitFor({ state: 'visible' });
  check(await fixedRow.count() === 0, 'deslizar à esquerda envia um lançamento individual à lixeira');
  await page.locator('#toast').getByRole('button', { name: 'Desfazer' }).click();
  check(await fixedRow.count() === 1, 'desfazer restaura o lançamento financeiro');
  await openFinanceQuickActions();
  await page.locator('#quick-actions-menu').getByRole('button', { name: 'Despesa', exact: true }).click();
  check(await page.locator('#dlg [data-dlg="accountId"]').inputValue() === latestAccount, 'novo lançamento reutiliza a conta usada por último');
  check(await page.locator('#dlg [data-dlg="category"]').inputValue() === latestCategory, 'novo lançamento reutiliza a categoria usada por último');
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();

  await page.getByRole('tab', { name: 'Planejamento', exact: true }).click();
  await page.locator('#fin-plan-tab-limites').click();
  await page.getByRole('button', { name: 'Gerenciar categorias' }).click();
  const ruleForm = page.locator('.finance-category-rule-form');
  await ruleForm.locator('[name="phrase"]').fill('Café Central');
  await ruleForm.locator('[name="category"]').selectOption({ label: 'Alimentação' });
  await ruleForm.locator('button[type="submit"]').click();
  check(await page.locator('.finance-category-rule-list li').filter({ hasText: 'Café Central' }).count() === 1,
    'regra automática é salva na gestão de categorias');
  const categoryIconShapes = await page.locator('.category-manager-item > .ci svg').evaluateAll((icons) => new Set(icons.map((item) => item.innerHTML)).size);
  check(categoryIconShapes > 1, 'categorias existentes exibem ícones próprios');
  await page.locator('.category-manager-item [data-action="category-edit"]').first().click();
  check(await page.locator('#dlg .category-icon-picker [data-dlg="icon"]').count() > 1
    && await page.locator('#dlg .category-icon-picker [data-dlg="icon"]:checked').count() === 1,
  'editor apresenta ícones em uma seleção visual acessível');
  await page.locator('#dlg [data-dlg="name"]').fill('Alimentação personalizada');
  const transportIcon = page.getByRole('radio', { name: 'Transporte', exact: true });
  await transportIcon.focus();
  await page.keyboard.press('Space');
  check(await transportIcon.isChecked(), 'seletor de ícone pode ser usado pelo teclado');
  await page.locator('#dlg [data-dlg="color"]').fill('#123abc');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  check(await page.locator('.category-manager-item').first().textContent().then((text) => text.includes('Alimentação personalizada')), 'categoria pode ter nome, ícone e cor personalizados');
  check(await page.locator('.category-manager-item').first().locator('.ci').getAttribute('style').then((style) => style.includes('#123abc')), 'cor personalizada aparece na categoria');

  const expenseCategories = page.locator('.category-manager-group').first();
  await expenseCategories.getByRole('button', { name: 'Adicionar' }).click();
  await page.locator('#dlg [data-dlg="parent"]').selectOption({ label: 'Moradia' });
  check(await page.locator('#dlg h2').textContent().then((text) => text.includes('subcategoria')), 'escolher uma categoria principal identifica a criação de subcategoria');
  await page.locator('#dlg [data-dlg="name"]').fill('Jardinagem');
  await page.locator('#dlg .category-icon-picker [data-dlg="icon"][value="home"]').check();
  await page.locator('#dlg [data-dlg="color"]').fill('#22aa88');
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
  const subcategory = page.locator('.category-manager-subcategories li').filter({ hasText: 'Moradia > Jardinagem' });
  check(await subcategory.count() === 1, 'subcategoria personalizada é adicionada ao grupo escolhido');
  check(await subcategory.locator('.ci').getAttribute('style').then((style) => style.includes('#22aa88')), 'subcategoria mantém sua própria cor');
  await page.locator('#dlg [data-action="dlg-close"]').last().click();
  check(await page.locator('.budget-list').getByText('Alimentação personalizada').count() === 1, 'renomear categoria atualiza os limites financeiros');
  await page.getByRole('button', { name: 'Gerenciar categorias' }).click();
  check((await page.locator('.finance-category-rule-list').textContent()).includes('Alimentação personalizada'),
    'renomear categoria atualiza a regra automática');
  await page.locator('#dlg [data-action="dlg-close"]').last().click();
  await page.getByRole('tab', { name: 'Visão geral', exact: true }).click();
  const renamedTransaction = page.locator('.finance-recent .fr').filter({ hasText: 'Mercado' });
  check(await renamedTransaction.locator('.meta2').textContent().then((text) => text.includes('Alimentação personalizada')), 'renomear categoria atualiza lançamentos existentes');
  check(await renamedTransaction.locator('.ci').getAttribute('style').then((style) => style.includes('#123abc')), 'ícone do lançamento usa a cor personalizada');

  await openFinanceQuickActions();
  await page.locator('#quick-actions-menu').getByRole('button', { name: 'Despesa', exact: true }).click();
  await page.locator('#dlg [data-dlg="amount"]').fill('5,00');
  await page.locator('#dlg [data-dlg="desc"]').fill('Café Central loja');
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
  const autoCategorized = page.locator('.finance-recent .fr').filter({ hasText: 'Café Central loja' });
  check((await autoCategorized.locator('.meta2').textContent()).includes('Alimentação personalizada'),
    'nova despesa aplica a regra automática atualizada');

  await page.locator('.fin-section-option[data-t="planejamento"]').click();
  await page.locator('#fin-plan-tab-objetivos').click();
  await page.locator('[data-action="goal-new"]').first().click();
  await page.locator('#dlg [data-dlg="name"]').fill('Meta vinculada de teste');
  await page.locator('#dlg [data-dlg="target"]').fill('1,00');
  const goalAccountId = await page.locator('#dlg [data-dlg="linkedAccountId"] option').evaluateAll((options) => (
    options.find((option) => option.value && !option.disabled)?.value
  ));
  check(Boolean(goalAccountId), 'objetivo oferece conta não creditícia para acompanhar o saldo');
  await page.locator('#dlg [data-dlg="linkedAccountId"]').selectOption(goalAccountId);
  check(await page.locator('#dlg [data-dlg="saved"]').isDisabled()
    && (await page.locator('#dlg').textContent()).includes('saldo total'),
  'vínculo de objetivo informa que o saldo integral da conta representa o progresso');
  await page.getByRole('button', { name: 'Criar objetivo', exact: true }).click();
  const linkedGoal = page.locator('.goal-item').filter({ hasText: 'Meta vinculada de teste' });
  check(await linkedGoal.count() === 1
    && (await linkedGoal.textContent()).includes('Saldo sincronizado com a conta')
    && await linkedGoal.getByRole('button', { name: 'Guardar' }).count() === 0,
  'objetivo vinculado acompanha a conta sem oferecer registro manual de contribuição');
  await page.locator('[data-action="goal-new"]').first().click();
  const reusedGoalAccountStatus = await page.locator('#dlg [data-dlg="linkedAccountId"] option').evaluateAll((options, id) => {
    const option = options.find((item) => item.value === id);
    return { disabled: option?.disabled, markup: option?.outerHTML };
  }, goalAccountId);
  check(reusedGoalAccountStatus.disabled,
    'uma conta não pode ser compartilhada entre objetivos');
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.locator('#dlg').waitFor({ state: 'detached' });
  const editLinkedGoal = linkedGoal.getByRole('button', { name: 'Editar' });
  await editLinkedGoal.evaluate((button) => button.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await editLinkedGoal.click();
  const linkedGoalSavedValue = await page.locator('#dlg [data-dlg="saved"]').inputValue();
  await page.locator('#dlg [data-dlg="linkedAccountId"]').selectOption('');
  check(!await page.locator('#dlg [data-dlg="saved"]').isDisabled()
    && await page.locator('#dlg [data-dlg="saved"]').inputValue() === linkedGoalSavedValue,
  'desvincular preserva o saldo atual como valor manual');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await page.locator('#dlg').waitFor({ state: 'detached' });
  check((await linkedGoal.textContent()).includes('acompanhamento manual')
    && await linkedGoal.getByRole('button', { name: 'Guardar' }).count() === 1,
  'objetivo pode voltar ao modo manual sem perder o progresso');

  await page.locator('.fin-section-option[data-t="resumo"]').click();
  await page.getByRole('button', { name: 'Despesa', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Receita', exact: true }).click();
  const date = new Date();
  date.setDate(date.getDate() + 1);
  const futureDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  await page.locator('#dlg [data-dlg="date"]').fill(futureDate);
  check(!await page.locator('#dlg [data-dlg="paid"]').isChecked(), 'data diferente de hoje desmarca recebimento');
  check(await page.locator('#dlg [data-dlg="settledDate"]').count() === 0, 'data de liquidação some enquanto o lançamento está pendente');
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('button', { name: 'Descartar alterações' }).click();

  await page.getByRole('tab', { name: 'Movimentações', exact: true }).click();
  await page.waitForFunction(() => document.activeElement?.dataset?.t === 'lancamentos');
  check(await page.evaluate(() => document.activeElement?.dataset?.t === 'lancamentos'), 'seção escolhida permanece focada');
  await openFinanceQuickActions();
  await page.locator('#quick-actions-menu').getByRole('button', { name: 'Despesa', exact: true }).click();
  await page.waitForTimeout(600);
  const positionsBefore = await page.locator('.finance-transaction-type button').evaluateAll((buttons) => {
    const dialog = document.querySelector('#dlg .dlg').getBoundingClientRect();
    return buttons.map((button) => {
      const { x, y } = button.getBoundingClientRect();
      return { x: x - dialog.x, y: y - dialog.y };
    });
  });
  await page.getByRole('button', { name: 'Transferência', exact: true }).click();
  const positionsAfter = await page.locator('.finance-transaction-type button').evaluateAll((buttons) => {
    const dialog = document.querySelector('#dlg .dlg').getBoundingClientRect();
    return buttons.map((button) => {
      const { x, y } = button.getBoundingClientRect();
      return { x: x - dialog.x, y: y - dialog.y };
    });
  });
  const stableTypePositions = positionsBefore.every((position, index) => (
    position.x === positionsAfter[index].x && Math.abs(position.y - positionsAfter[index].y) < 2
  ));
  check(stableTypePositions, 'tipos de lançamento mantêm posição ao selecionar transferência', JSON.stringify({ positionsBefore, positionsAfter }));
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('button', { name: 'Descartar alterações' }).click();

  await page.getByRole('tab', { name: 'Visão geral', exact: true }).click();
  await page.setViewportSize({ width: 320, height: 720 });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Finanças não tem overflow horizontal em 320 px');
  check(await page.locator('.header-actions .nav-quick-trigger').isVisible()
    && !await page.locator('.finance-quick-control').count()
    && !await page.locator('.finance-header-trigger').count()
    && !await page.locator('.finance-fab-trigger').count()
    && !await page.locator('.global-quick-fab').count(),
  'celular mantém o atalho financeiro no cabeçalho, igual às outras telas, sem botão flutuante duplicado');
  await page.setViewportSize({ width: 1366, height: 768 });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Finanças não tem overflow horizontal em desktop');
  check(await page.locator('.header-actions .nav-quick-trigger').isVisible()
    && !await page.locator('.finance-quick-control').count()
    && !await page.locator('.global-quick-fab').count(),
  'desktop usa o mesmo atalho do cabeçalho, sem botão flutuante');
  await openFinanceQuickActions();
  check(!await page.locator('.finance-actions-backdrop').count()
    && await page.locator('.header-actions .quick-actions-menu').isVisible(),
  'menu abre no cabeçalho no desktop, sem fundo escurecido');
  await page.keyboard.press('Escape');
  const overviewDesktopLayout = await page.evaluate(() => {
    const categories = document.querySelector('.finance-category-breakdown').getBoundingClientRect();
    const recent = document.querySelector('.finance-recent').getBoundingClientRect();
    return recent.top >= categories.bottom - 1;
  });
  check(overviewDesktopLayout, 'composição do mês e últimos lançamentos ficam empilhados, sem sobreposição, no desktop');
  check(await page.locator('.finance-recent .list').evaluate((list) => getComputedStyle(list).gridTemplateColumns.split(' ').length === 1), 'últimos lançamentos organizados em lista limpa de largura inteira no desktop');
  await page.setViewportSize({ width: 390, height: 844 });
  const overviewMobileLayout = await page.evaluate(() => {
    const categories = document.querySelector('.finance-category-breakdown').getBoundingClientRect();
    const recent = document.querySelector('.finance-recent').getBoundingClientRect();
    return recent.top >= categories.bottom;
  });
  check(overviewMobileLayout, 'composição do mês e últimos lançamentos continuam empilhados no celular');
  check(await page.locator('.fin-section-menu').evaluate((menu) => (
    menu.scrollWidth <= menu.clientWidth
      && [...menu.querySelectorAll('.fin-section-option')].length === 3
      && new Set([...menu.querySelectorAll('.fin-section-option')].map((option) => Math.round(option.getBoundingClientRect().top))).size === 1
  )), 'as três seções de Finanças cabem em uma linha no celular');

  await openFinanceQuickActions();
  await page.locator('#quick-actions-menu').getByRole('button', { name: 'Despesa', exact: true }).click();
  await page.locator('#dlg [data-dlg="amount"]').fill('330,00');
  await page.locator('#dlg [data-dlg="desc"]').fill('Teste de limite de orçamento');
  await page.locator('#dlg [data-dlg="category"]').selectOption({ label: 'Alimentação personalizada' });
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
  await page.locator('.fin-section-option[data-t="planejamento"]').click();
  await page.locator('#fin-plan-tab-limites').click();
  const budgetAlert = page.locator('.budget-list .budget-threshold-alert');
  check(await budgetAlert.count() === 1
    && (await budgetAlert.first().textContent()).includes('pelo menos 80%')
    && (await page.locator('.budget-list [data-c="Alimentação personalizada"]').getAttribute('aria-label')).includes('80%'),
  'orçamento mostra aviso acessível ao atingir 80% sem ultrapassar o limite');
  await page.locator('.budget-list [data-c="Alimentação personalizada"]').click();
  check(await page.locator('#dlg [data-dlg="alertPct"]').inputValue() === '80'
    && await page.locator('#dlg [data-dlg="pinned"]').count() === 1,
  'diálogo do limite oferece percentual de alerta (padrão 80%) e opção de fixar na Visão geral');
  await page.locator('#dlg [data-dlg="alertPct"]').selectOption('100');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  check(await page.locator('.budget-list .budget-threshold-alert').count() === 0,
  'alerta do limite respeita o percentual escolhido para a categoria');

  await goToAccounts();
  await page.locator('.finance-account-option[data-t="contas"]').click();
  await page.getByRole('button', { name: 'Nova conta', exact: true }).click();
  check(await page.locator('#dlg [data-action="tx-save-and-another"]').count() === 0,
    'cadastro de conta não oferece continuar e salvar');
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();

  await openFinanceQuickActions();
  await page.locator('#quick-actions-menu').getByRole('button', { name: 'Despesa', exact: true }).click();
  const defaultAmountValue = await page.locator('#dlg [data-dlg="amount"]').inputValue();
  await page.locator('#dlg [data-dlg="amount"]').fill('12,34');
  await page.locator('#dlg [data-dlg="desc"]').fill('Teste continuar e salvar');
  await page.locator('#dlg [data-action="tx-save-and-another"]').click();
  check(await page.locator('#dlg [data-dlg="amount"]').inputValue() === defaultAmountValue
    && await page.locator('#dlg [data-dlg="desc"]').inputValue() === ''
    && await page.locator('#dlg [data-action="tx-save-and-another"]').count() === 1,
  'continuar e salvar registra o lançamento e limpa os campos para outro');
  await page.setViewportSize({ width: 320, height: 844 });
  check(await page.locator('#dlg .dlg').evaluate((dialog) => dialog.scrollWidth <= dialog.clientWidth),
    'rodapé com continuar e salvar cabe no diálogo em 320 px');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.locator('.fin-section-option[data-t="lancamentos"]').click();
  const continuedTransaction = page.locator('#tx-results .fr').filter({ hasText: 'Teste continuar e salvar' });
  check(await continuedTransaction.count() === 1, 'lançamento salvo ao continuar aparece em Movimentações');
  await continuedTransaction.locator('[data-action="edit-tx"]').click();
  check(await page.locator('#dlg [data-action="tx-save-and-another"]').count() === 0,
    'edição de lançamento não oferece continuar e salvar');
  await page.locator('#dlg .head [data-action="dlg-close"]').click();

  check(errors.length === 0, 'sem erros no console', errors.slice(0, 3).join(' | '));

  await browser.close();
  process.exit(results.every(Boolean) ? 0 : 1);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
