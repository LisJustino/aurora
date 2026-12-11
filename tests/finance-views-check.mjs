// Monta cada aba de Finanças com cartão e vários vencimentos, para pegar import faltando.
import assert from 'node:assert/strict';
// O app lê window e document já na carga dos módulos; um objeto que aceita tudo basta para montar o HTML.
const any = new Proxy(function () {}, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => '' : key === 'then' ? undefined : any),
  apply: () => any,
  construct: () => any,
});
for (const name of ['window', 'document', 'localStorage', 'location', 'history', 'matchMedia']) {
  Object.defineProperty(globalThis, name, { value: any, configurable: true, writable: true });
}

const { S, ui, setFinancePanelViews } = await import('../src/js/app/state.js');
const { finResumo } = await import('../src/js/app/finance-view-summary.js');
const { finLanc } = await import('../src/js/app/finance-view-transactions.js');
const { finContasCartoes } = await import('../src/js/app/finance-view-accounts.js');
const { finPlanejamento } = await import('../src/js/app/finance-view-planning.js');
const { finRel } = await import('../src/js/app/finance-view-reports.js');
const { today } = await import('../src/js/utils/dates.js');

const day = today();
S.finance.accounts = [
  { id: 'b', name: 'Conta', type: 'checking', initialCents: 100000 },
  { id: 'c', name: 'Cartão', type: 'credit', initialCents: -5000, limitCents: 200000, closingDay: 3, dueDay: 10 },
];
S.finance.tx = [
  ...Array.from({ length: 6 }, (_, i) => ({
    id: `p${i}`,
    type: 'out',
    accountId: 'b',
    category: 'Moradia',
    cents: 1000,
    date: day,
    paid: false,
  })),
  { id: 'card-purchase', type: 'out', accountId: 'c', category: 'Compras', cents: 1500, date: day, paid: false },
];
setFinancePanelViews({ contas: finContasCartoes, planejamento: finPlanejamento, relatorios: finRel });
ui.finMonth = day.slice(0, 7);

const renders = (view) => assert.ok(String(view().s).length > 100);
renders(finResumo);
const monthlySummary = finResumo().s;
assert.match(monthlySummary, /Gasto no mês/);
assert.match(monthlySummary, /Para onde foi/);
assert.match(monthlySummary, /A vencer/);
assert.match(monthlySummary, /livres até/);
assert.doesNotMatch(monthlySummary, /\[object Object\]/);
for (const mode of ['lista', 'calendario']) {
  ui.finViewMode = mode;
  ui.finAcc = 'b';
  renders(finLanc);
}
for (const tab of ['contas', 'cartoes']) {
  ui.finAccountTab = tab;
  renders(finContasCartoes);
}
for (const tab of ['limites', 'objetivos', 'compromissos']) {
  ui.finPlanTab = tab;
  renders(finPlanejamento);
}
ui.finPlanTab = 'relatorios';
for (const tab of ['resumo', 'projecao', 'categorias', 'comparar']) {
  ui.finReportTab = tab;
  renders(finPlanejamento);
}
console.log('finance views ok');
process.exit(0);
