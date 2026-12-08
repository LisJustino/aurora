const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const BASE = process.argv[2] || 'http://localhost:5173';

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  try {
    // 1) Início: captura rápida inteligente (finanças + água) + Busca com ação direta
    await page.goto(`${BASE}/?preview#inicio`, { waitUntil: 'networkidle' });
    await page.locator('#home-quick-title-input').waitFor({ state: 'visible' });

    const quickInput = page.locator('#home-quick-title-input');
    const preview = page.locator('#home-quick-date-preview');

    // Finance quick capture
    await quickInput.fill('mercado 85,50');
    await page.waitForTimeout(80);
    const finPreviewText = await preview.textContent();
    assert.match(finPreviewText || '', /Finanças.*85,50/, `Prévia financeira inesperada: ${finPreviewText}`);
    assert.equal(await preview.getAttribute('data-kind'), 'finance');
    await quickInput.press('Enter');
    await page.locator('.toast').waitFor({ state: 'visible' });
    const finToast = await page.locator('.toast-message').textContent();
    assert.match(finToast || '', /Despesa registrada.*mercado.*85,50/i, `Toast financeiro inesperado: ${finToast}`);

    // Water quick capture
    await quickInput.fill('água 300ml');
    await page.waitForTimeout(80);
    const waterPreviewText = await preview.textContent();
    assert.match(waterPreviewText || '', /Hidratação.*\+300 mL/, `Prévia de água inesperada: ${waterPreviewText}`);
    assert.equal(await preview.getAttribute('data-kind'), 'water');
    await quickInput.press('Enter');
    await page.waitForTimeout(150);
    const waterToast = await page.locator('.toast-message').textContent();
    assert.match(waterToast || '', /300 mL registrados/i, `Toast de água inesperado: ${waterToast}`);

    // Global Search direct quick action on pending task
    await page.keyboard.press('Escape');
    await page.locator('h1').click();
    await page.keyboard.press('/');
    const searchInput = page.locator('#f0');
    await searchInput.waitFor({ state: 'visible' });
    await searchInput.fill('Revisar');
    const quickTaskBtn = page.locator('[data-action="search-quick-task"]').first();
    await quickTaskBtn.waitFor({ state: 'visible' });
    const beforeLabel = (await quickTaskBtn.textContent())?.trim();
    assert.equal(beforeLabel, 'Concluir');
    await quickTaskBtn.click();
    await page.waitForTimeout(150);
    const afterLabel = (await page.locator('[data-action="search-quick-task"]').first().textContent())?.trim();
    assert.equal(afterLabel, 'Reabrir');
    await page.keyboard.press('Escape');

    // 2) Finanças -> Movimentações: pendentes acima do divisor e pagos/recebidos abaixo
    await page.goto(`${BASE}/?preview#financas`, { waitUntil: 'networkidle' });
    await page.locator('[data-action="fin-tab"][data-t="lancamentos"]').click();
    await page.locator('.fin-status-pending').waitFor({ state: 'visible' });
    await page.locator('.fin-status-settled.has-divider').waitFor({ state: 'visible' });

    const orderOk = await page.evaluate(() => {
      const pending = document.querySelector('.fin-status-pending');
      const settled = document.querySelector('.fin-status-settled.has-divider');
      if (!pending || !settled) return false;
      return Boolean(pending.compareDocumentPosition(settled) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    assert.equal(orderOk, true, 'Seção de pendentes deve vir antes da seção de pagos e recebidos');

    const pendingCountBefore = await page.locator('.fin-status-pending .list > li').count();
    const settledCountBefore = await page.locator('.fin-status-settled .list > li').count();
    assert.ok(pendingCountBefore >= 1 && settledCountBefore >= 1);

    // Pagar o primeiro item pendente -> deve descer para a seção de pagos
    await page.locator('.fin-status-pending [data-action="tx-paid"]').first().click();
    await page.waitForTimeout(150);
    const settledCountAfter = await page.locator('.fin-status-settled .list > li').count();
    assert.equal(settledCountAfter, settledCountBefore + 1, 'Item pago deve descer para a seção de pagos');

    // 3) Cartão de crédito + limite em compra parcelada: prévia ao vivo + quebra ciclo atual vs parcelas futuras + quitação libera limite
    await page.locator('[data-action="fin-tab"][data-t="contas"]').click();
    await page.locator('[data-action="fin-account-tab"][data-t="cartoes"]').click();
    await page.locator('.cc').first().waitFor({ state: 'visible' });
    await page.locator('.cc [data-action="tx-new-card"]').first().click();
    await page.locator('#tx-card-limit-preview').waitFor({ state: 'visible' });

    await page.locator('#dlg [data-dlg="amount"]').fill('120000');
    await page.locator('#dlg [data-dlg="desc"]').fill('Notebook teste');
    await page.locator('#dlg [data-dlg="repeat"]').selectOption('parcel');
    await page.locator('#dlg [data-dlg="times"]').fill('12');
    await page.waitForTimeout(80);

    const limitPreviewText = (await page.locator('#tx-card-limit-preview').textContent()) || '';
    assert.match(limitPreviewText, /Consome R\$\s*1\.200,00 do limite agora.*12× de R\$\s*100,00/i, `Prévia de limite inesperada: ${limitPreviewText}`);

    await page.locator('#dlg [data-action="tx-save"]').click();
    await page.locator('.cc-limit-split').first().waitFor({ state: 'visible' });
    const cardSplitText = (await page.locator('.cc-limit-split').first().textContent()) || '';
    assert.match(cardSplitText, /Ciclo atual/i);
    assert.match(cardSplitText, /Parcelas futuras.*11 parcelas/i, `Quebra de parcelas futuras inesperada: ${cardSplitText}`);
    assert.equal(await page.locator('.cc-limit-seg--future').count() >= 1, true, 'Barra de limite deve destacar segmento de parcelas futuras');

    assert.deepEqual(errors, [], `Erros no console: ${errors.join('; ')}`);
    console.log('aurora-quick-flows: todos os cenários passaram sem erros no console.');
  } finally {
    await browser.close();
  }
})();
