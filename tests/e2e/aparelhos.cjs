// A mesma conta em dois aparelhos: o que muda em um aparece no outro, e nada fica sem a conta dele.
const assert = require('node:assert/strict');
const {
  DATABASE_URL,
  DATABASE_KEY,
  prepare,
  title,
  waitTitle,
  enter,
  comeBack,
  pull,
  waitSaved,
  waitUntil,
} = require('../support/fake-account.cjs');
const runCases = require('./run-cases.cjs');

process.env.VITE_SUPABASE_LOCAL_URL = DATABASE_URL;
process.env.VITE_SUPABASE_LOCAL_ANON_KEY = DATABASE_KEY;

const isAnyDeleted = (user) => user.database.rows('finance_accounts').some(({ deleted_at: deletedAt }) => deletedAt);
/** Outro aparelho abre a mesma conta e toca na primeira coisa do dia: `.btn-primary` resolve, `.btn-light` adia. */
async function tapElsewhere(page, base, button = '.btn-primary') {
  const other = await page.context().newPage();
  await other.goto(`${base}/inicio`);
  await waitTitle(other, 'Faltam 6 coisas');
  await other.locator(`.path-now ${button}`).click();
  await waitTitle(other, 'Faltam 5 coisas');
  return other;
}
/** Um aparelho que leu a conta agora. O que ele grava depois não vê o que os outros mudaram no meio. */
async function openDevice(user) {
  const { RelationalAccountStore } = await import('../../src/js/data/relational-account-store.js');
  const store = new RelationalAccountStore(user.database, user.id);
  const before = await store.load();
  return async (change) => {
    const account = structuredClone(before);
    change(account);
    await store.save(account, before);
  };
}

const cases = {
  async 'ao voltar para o app depois de um tempo, aparece o que mudou no outro aparelho'(page, { base }) {
    await enter(page);
    await tapElsewhere(page, base);
    await comeBack(page, 1);
    await page.waitForTimeout(300);
    assert.equal(await title(page), 'Faltam 6 coisas');
    await comeBack(page, 10);
    await waitTitle(page, 'Faltam 5 coisas');
  },
  async 'mudou no outro aparelho: as duas mudanças ficam'(page, { base, user }) {
    const report = () => user.database.rows('tasks').find((task) => task.title === 'Enviar o relatório do mês');
    const lateDay = report().due_date;
    await enter(page);
    await tapElsewhere(page, base, '.btn-light');
    await waitUntil(() => report().due_date !== lateDay);
    await page.locator('.path-now .btn-primary').click();
    await waitTitle(page, 'Faltam 5 coisas');
    await waitUntil(() => report().is_completed);
    assert.notEqual(report().due_date, lateDay);
    await page.reload();
    await waitTitle(page, 'Faltam 5 coisas');
    assert.equal(await page.locator('.path-next', { hasText: 'Enviar o relatório' }).count(), 0);
  },
  async 'puxar a tela traz o que mudou em outro aparelho'(page, { base, width }) {
    if (width >= 992) return;
    await enter(page);
    const other = await tapElsewhere(page, base);
    await waitSaved(other);
    await other.close();
    await page.bringToFront();
    await pull(page, 70);
    await page.waitForFunction(() => !document.querySelector('.pull-notice'));
    assert.equal(await title(page), 'Faltam 6 coisas', 'puxar pouco não atualiza');
    await pull(page, 220, { from: [180, 90] });
    await page.locator('.pull-notice', { hasText: 'Atualizando…' }).waitFor();
    await waitTitle(page, 'Faltam 5 coisas');
    await page.waitForFunction(() => !document.querySelector('.pull-notice'));
    assert.equal(await page.locator('#page').evaluate((area) => area.style.translate), '');
  },
  async 'o gasto novo numa conta que outro aparelho apagou traz a conta'(page, { user }) {
    const { addEntry } = await import('../../src/js/features/finance/entry.js');
    const { removeAccount } = await import('../../src/js/features/finance/wallet.js');
    const { today } = await import('../../src/js/utils/dates.js');
    const now = new Date();
    const spent = { type: 'out', title: 'Feira', category: 'Outros', cents: 3000, date: today(), accountId: 'reserva' };
    await enter(page);
    const [here, there] = [await openDevice(user), await openDevice(user)];
    await there((account) => removeAccount(account, 'reserva', now));
    await here((account) => addEntry(account, spent, { today: today(), now }));
    assert.ok(isAnyDeleted(user));
    await comeBack(page, 10);
    await waitUntil(() => !isAnyDeleted(user));
  },
  async 'o lançamento restaurado traz a conta dele, apagada depois'(page, { base, user }) {
    const { removeEntries } = await import('../../src/js/features/finance/entry.js');
    const { removeAccount } = await import('../../src/js/features/finance/wallet.js');
    const now = new Date();
    const change = await openDevice(user);
    await change((account) => {
      removeEntries(account, 'mercado', { now });
      removeAccount(account, 'conta', now);
    });
    await page.goto(`${base}/ajustes/dados?tela=lixeira`);
    await enter(page, 'Lixeira');
    await page.locator('.list-row', { hasText: 'Mercado' }).getByRole('button', { name: 'Restaurar' }).click();
    await page.locator('#toast.show', { hasText: 'De volta, junto com Conta do dia a dia' }).waitFor();
    await page.getByText('Nada apagado nos últimos 30 dias.').waitFor();
    await waitUntil(() => !isAnyDeleted(user));
  },
};

runCases({ url: '/entrar', ready: '#email', cases, prepare });
