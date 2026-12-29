// Primeiro acesso com cliques de verdade: criar a conta, responder aos três passos e o app ainda vazio.
const assert = require('node:assert/strict');
const {
  DATABASE_URL,
  DATABASE_KEY,
  prepare,
  waitTitle,
  press,
  addNames,
  path,
  waitUntil,
} = require('../support/fake-account.cjs');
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

process.env.VITE_SUPABASE_LOCAL_URL = DATABASE_URL;
process.env.VITE_SUPABASE_LOCAL_ANON_KEY = DATABASE_KEY;

const sheet = (page) => page.locator('.sheet.show:not(.hiding)');
const toast = (page, text) => page.locator('#toast.show', { hasText: text }).waitFor();
const row = (page, name) => page.locator('.list-row', { hasText: name });
const contrast = (page) => page.evaluate(() => document.documentElement.dataset.contrast || '');

/** Quem chega pelo Google e aceita os termos. Para na última pergunta do começo. */
async function joinWithGoogle(page, base, supabase) {
  const jo = supabase.addUser({ email: 'jo@exemplo.com', name: '', provider: 'google' });
  supabase.google = jo;
  await page.goto(`${base}/entrar`);
  await press(page, 'Continuar com Google');
  await waitTitle(page, 'Falta pouco.');
  await page.locator('#name').fill('Jo');
  await page.locator('[name=age]').check();
  await page.locator('[name=terms]').check();
  await press(page, 'Continuar');
  await waitTitle(page, 'O que entra no seu dia?');
  await press(page, 'Continuar');
  await waitTitle(page, 'O que falta fazer hoje?');
  return jo;
}
const closeSheet = async (page) => {
  await sheet(page).locator('[data-action=close-sheet]').click();
  await page.locator('.sheet').waitFor({ state: 'detached' });
};

const cases = {
  async 'criar conta, confirmar o código e responder aos três passos'(page, { base, supabase }) {
    await page.goto(`${base}/criar-conta`);
    await waitTitle(page, 'Comece por hoje.');
    await page.getByRole('button', { name: 'Acessibilidade' }).click();
    await page.locator('.switch-row', { hasText: 'Mais contraste' }).click();
    await page.locator('.sheet [data-action=close-sheet]').click();
    await page.locator('.sheet').waitFor({ state: 'detached' });
    await page.locator('#email').fill('jo@exemplo.com');
    await page.locator('#password').fill('uma frase comprida');
    await press(page, 'Criar conta');
    await page.locator('#form-error', { hasText: '16 anos ou mais' }).waitFor();
    await page.locator('[name=age]').check();
    await page.locator('[name=terms]').check();
    await press(page, 'Criar conta');
    await waitTitle(page, 'Olhe o seu e-mail.');
    await page.locator('#code').fill(supabase.codeFor('jo@exemplo.com'));
    await press(page, 'Continuar');
    await waitTitle(page, 'Como te chamamos?');
    await press(page, 'Continuar');
    await page.getByText('Falta o seu nome ou apelido.').waitFor();
    await page.locator('#first-name').fill('Jo');
    await press(page, 'Continuar');
    await waitTitle(page, 'O que entra no seu dia?');
    assert.equal(await page.locator('[name=area][value=cycle]').isChecked(), false);
    await page.locator('.choice', { hasText: 'Diário' }).click();
    await press(page, 'Continuar');
    await waitTitle(page, 'O que falta fazer hoje?');
    await page.locator('#step-text').fill('dentista às 23:50');
    await page.keyboard.press('Enter');
    await row(page, 'Dentista').waitFor();
    await press(page, 'Ver o meu dia');
    await waitTitle(page, 'Falta 1 coisa');
    assert.equal(path(page), '/inicio');
    assert.equal(await contrast(page), 'high');
    await page.reload();
    await waitTitle(page, 'Falta 1 coisa');
    assert.equal(await contrast(page), 'high');
    assert.deepEqual((await addNames(page)).slice(-2), ['Objetivo', 'Hábito']);
  },
  async 'conta nova e vazia mostra por onde começar'(page, { base, supabase, width }) {
    const jo = await joinWithGoogle(page, base, supabase);
    // Fechar a folha sem criar a conta não guarda nada pela metade.
    await page.getByRole('button', { name: 'Pagar a internet' }).click();
    await sheet(page).getByRole('heading', { name: 'De onde vai sair?' }).waitFor();
    await closeSheet(page);
    await press(page, 'Ver o meu dia');
    await waitTitle(page, 'Dia livre');
    assert.deepEqual(jo.database.rows('tasks'), []);
    assert.equal(await page.locator('.new-dot:visible').count(), 0, 'conta nova não tem novidade por ver');
    assert.equal(await page.locator('#page .list-row').count(), 3);
    await row(page, 'Escrever o que falta hoje').click();
    if (width < 992) await sheet(page).getByRole('heading', { name: 'Nova tarefa' }).waitFor();
    else assert.equal(await page.evaluate(() => document.activeElement.id), 'capture-text');
  },
  async 'o gasto escrito antes de criar a conta não se perde'(page, { base, supabase, width }) {
    if (width < 992) return; // no celular, quem lança é o "+"
    const jo = await joinWithGoogle(page, base, supabase);
    await press(page, 'Ver o meu dia');
    await waitTitle(page, 'Dia livre');
    const text = page.locator('#capture-text');
    await openCapture(page);
    await text.fill('mercado 54,90 ontem');
    await page.keyboard.press('Enter');
    await sheet(page).getByRole('heading', { name: 'De onde saiu?' }).waitFor();
    await closeSheet(page);
    await openCapture(page);
    assert.equal(await text.inputValue(), 'mercado 54,90 ontem');
    await text.press('Enter');
    await sheet(page).locator('[name=name]').fill('Nubank');
    await sheet(page).locator('[name=cents]').fill('50000');
    await press(page, 'Criar conta e lançar');
    await toast(page, 'Lançado ontem');
    assert.equal(await text.inputValue(), '');
    await waitUntil(() => jo.database.rows('finance_transactions').length === 1);
    assert.deepEqual(jo.database.rows('tasks'), []);
    assert.equal(await page.locator('#page .list-row').count(), 2, 'a conta já foi criada e sai da lista');
    await row(page, 'Escolher um hábito').click();
    await page.getByRole('heading', { name: 'Comece com um só' }).waitFor();
    await page.goto(`${base}/financas?tela=contas`);
    // O saldo é o que a pessoa disse ter agora: o gasto de ontem não sai dele outra vez.
    await page.locator('#page', { hasText: 'R$ 500,00' }).waitFor();
  },
  async 'e-mail que já tem conta diz para entrar'(page, { base }) {
    await page.goto(`${base}/criar-conta`);
    await page.locator('#email').fill('marina@exemplo.com');
    await page.locator('#password').fill('uma frase comprida');
    await page.locator('[name=age]').check();
    await page.locator('[name=terms]').check();
    await press(page, 'Criar conta');
    await page.locator('#form-error', { hasText: 'Esse e-mail já tem conta' }).waitFor();
  },
};

runCases({ url: '/entrar', ready: '#email', cases, prepare });
