import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

// Smoke do protótipo unificado (docs/direcoes): fluxos críticos de ponta a ponta.
// Complementa os checks de src/ — aqui o alvo é o comportamento aprovado no protótipo.
const here = path.dirname(fileURLToPath(import.meta.url));
const protoPath = path.join(here, '..', 'docs', 'direcoes', 'prototipo-aurora.html');
// O protótipo fica só no computador de quem desenha; sem ele (como no CI), não há o que conferir.
if (!existsSync(protoPath)) {
  console.log('prototipo-check: protótipo ausente, ignorado');
  process.exit(0);
}
const protoUrl = pathToFileURL(protoPath).href;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const pageErrors = [];
page.on('pageerror', e => pageErrors.push(e.message));

try {
  await page.goto(protoUrl, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => page.goto(protoUrl));
  await page.waitForTimeout(1600);

  // Landing: prévia com o botão flutuante atual
  const fabLanding = await page.evaluate(() => document.querySelector('.lp-fab')?.textContent.trim());
  assert.equal(fabLanding, '+ Capturar');

  // Botão "+" contextual: rótulo certo por aba
  await page.click('.tab-btn[data-goto="planejar"]');
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => document.querySelector('#fab-plus .fab-label')?.textContent.trim()), 'Tarefa');

  // Listas: item com quantidade (botão e Enter)
  await page.evaluate(() => document.querySelector('[data-seg-target="plan-listas"]')?.click());
  await page.waitForTimeout(400);
  await page.fill('[data-list-input="1"]', 'Leite');
  await page.fill('[data-list-qty-input="1"]', '2 litros');
  await page.click('[data-list-add="1"]');
  await page.waitForTimeout(350);
  const temLeite = await page.evaluate(() =>
    [...document.querySelectorAll('#lists-container .list-item-row')].some(r => r.textContent.includes('Leite') && r.textContent.includes('2 litros')));
  assert.equal(temLeite, true, 'item com quantidade deve aparecer na lista');

  // Excluir lista: confirmação → Lixeira → restaurar volta ao lugar
  await page.evaluate(() => document.querySelector('[data-list-del="1"]')?.click());
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => document.getElementById('confirm-delete-overlay')?.classList.contains('is-open')), true, 'exclusão deve pedir confirmação');
  await page.click('#confirm-delete-ok');
  await page.waitForTimeout(400);
  const sumiu = await page.evaluate(() => !document.querySelector('[data-list-add="1"]'));
  assert.equal(sumiu, true, 'lista deve sair da tela após confirmar');
  await page.click('#top-avatar-btn');
  await page.click('#avatar-menu [data-goto="ajustes"]');
  await page.waitForTimeout(400);
  await page.click('[data-aj-section="dados"]');
  await page.waitForTimeout(400);
  const naLixeira = await page.evaluate(() =>
    (document.getElementById('trash-list')?.textContent || '').includes('Compras da semana'));
  assert.equal(naLixeira, true, 'lista apagada deve estar na Lixeira');
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('[data-trash-restore]')]
      .find(b => b.closest('.aj-row')?.textContent.includes('Compras da semana'));
    btn?.click();
  });
  await page.waitForTimeout(350);
  await page.click('.tab-btn[data-goto="planejar"]');
  await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelector('[data-seg-target="plan-listas"]')?.click());
  await page.waitForTimeout(350);
  const voltou = await page.evaluate(() => !!document.querySelector('[data-list-add="1"]'));
  assert.equal(voltou, true, 'restaurar deve trazer a lista de volta');

  // Hábitos: detalhe com sequência calculada e retroativo
  await page.click('.tab-btn[data-goto="habitos"]');
  await page.waitForTimeout(450);
  await page.evaluate(() => document.querySelector('#view-habitos .card.list .row')?.click());
  await page.waitForTimeout(450);
  const streakTxt = await page.evaluate(() => document.getElementById('habit-detail-streak')?.textContent.trim());
  assert.match(streakTxt || '', /Sequência atual:/);
  const diaOk = await page.evaluate(() => {
    const btn = [...document.querySelectorAll('#habit-detail-week [data-habit-day]:not(:disabled)')].find(b => b.getAttribute('aria-pressed') === 'false');
    if (!btn) return null;
    const key = btn.dataset.habitDay;
    btn.click();
    return key;
  });
  await page.waitForTimeout(300);
  if (diaOk) {
    const pressed = await page.evaluate((key) =>
      document.querySelector(`#habit-detail-week [data-habit-day="${key}"]`)?.getAttribute('aria-pressed'), diaOk);
    assert.equal(pressed, 'true');
  }
  await page.evaluate(() => document.getElementById('habit-detail-close')?.click());
  await page.waitForTimeout(300);

  // Finanças: meses navegáveis, saldo somado das contas, categorias dinâmicas
  await page.click('.tab-btn[data-goto="financas"]');
  await page.waitForTimeout(450);
  const saldoDez = await page.evaluate(() => document.querySelector('#view-financas .fin-balance .val')?.textContent.trim());
  assert.equal(saldoDez, 'R$ 3.420', 'saldo de dezembro = soma das contas');
  await page.click('#fin-month-prev');
  await page.waitForTimeout(350);
  const rotuloNov = await page.evaluate(() => document.getElementById('fin-month-label')?.textContent.trim());
  assert.equal(rotuloNov, 'Novembro 2026');
  const cats = await page.evaluate(() =>
    [...document.querySelectorAll('#fin-cat-bars .cat-bar-row')].map(r => r.dataset.catbud));
  assert.ok(cats.includes('Saúde'), 'Para onde foi deve incluir todas as categorias do mês');

  // Notificações: limpar todas tem Desfazer
  await page.click('#top-alerts-btn');
  await page.waitForTimeout(400);
  const antesLimpar = await page.evaluate(() => document.querySelectorAll('.alerts-entry').length);
  assert.ok(antesLimpar > 0);
  await page.click('#btn-alerts-clear');
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(() => document.querySelectorAll('.alerts-entry').length), 0);
  await page.click('.toast-action');
  await page.waitForTimeout(350);
  const depoisDesfazer = await page.evaluate(() => document.querySelectorAll('.alerts-entry').length);
  assert.equal(depoisDesfazer, antesLimpar, 'Desfazer deve restaurar as notificações');

  // Ciclo: todos os chips com ícone; salvar sem fluxo é bloqueado; com fluxo grava
  await page.evaluate(() => document.getElementById('btn-cycle-log')?.click());
  await page.waitForTimeout(450);
  const semIcone = await page.evaluate(() =>
    [...document.querySelectorAll('#cycle-log-overlay .chip')].filter(c => !c.querySelector('i')).length);
  assert.equal(semIcone, 0, 'todos os chips do ciclo precisam de ícone');
  await page.click('#btn-save-cycle-log');
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(() => document.getElementById('cycle-log-overlay').classList.contains('is-open')), true);
  await page.evaluate(() => {
    document.querySelector('[data-cycle-single="fluxo"] [data-cycle-value="Moderado"]')?.click();
    document.querySelector('[data-cycle-single="corrimento"] [data-cycle-value="Transparente"]')?.click();
    document.querySelector('[data-cycle-multi] [data-cycle-value="Enxaqueca"]')?.click();
  });
  await page.waitForTimeout(250);
  await page.click('#btn-save-cycle-log');
  await page.waitForTimeout(400);
  const registroTxt = await page.evaluate(() =>
    (document.getElementById('cycle-records-list')?.textContent || '').replace(/\s+/g, ' '));
  assert.ok(registroTxt.includes('Corrimento transparente'), 'registro salvo deve incluir o corrimento');
  assert.ok(registroTxt.includes('Enxaqueca'));

  assert.deepEqual(pageErrors, [], `erros de página: ${pageErrors.join(' | ')}`);
  console.log('prototipo-check: ok');
} finally {
  await browser.close();
}
