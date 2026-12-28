// O mês, o filtro de pessoal e empresa, lançar, cartão, contas fixas e MEI. Os valores esperados foram feitos à mão.
import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleAccount } from '../src/js/app/sample-account.js';
import { openBills, todayItems, upcomingBills } from '../src/js/features/day/items.js';
import { toggleItem } from '../src/js/features/day/resolve.js';
import { laterInvoices, owedCents, payInvoice, splitInvoice } from '../src/js/features/finance/card.js';
import {
  categoryChoices,
  entryProblem,
  guessCategory,
  removeEntries,
  setEntryCategory,
  updateEntry,
} from '../src/js/features/finance/entry.js';
import { meiOverview, toggleDas } from '../src/js/features/finance/mei.js';
import {
  categoryHistory,
  categoryLimit,
  monthLimits,
  monthOverview,
  scopedFinance,
  setCategoryLimit,
} from '../src/js/features/finance/month.js';
import { chooseCategory, importStatement, readStatement } from '../src/js/features/finance/statement-import.js';
import {
  accountGroups,
  removeAccount,
  removeFixed,
  saveAccount,
  saveFixed,
} from '../src/js/features/finance/wallet.js';
import { balancesOf, context, launch, openAccount, today } from './support/finance-account.mjs';

test('salário na empresa: aparece em Tudo, e em Pessoal só o que foi transferido', () => {
  const account = openAccount();
  launch(account, { type: 'in', title: 'salário', accountId: 'pj', cents: 600000 });
  launch(account, { type: 'tr', title: '', accountId: 'pj', toAccountId: 'pf', cents: 200000 });
  launch(account, { cents: 50000 });
  const left = (scope) => monthOverview(account, '2026-12', { today, scope }).leftCents;
  assert.equal(left('all'), 550000);
  assert.equal(left('pf'), 150000);
  assert.equal(left('pj'), 400000);
  assert.equal(scopedFinance(account.finance, 'pf').tx.length, 2);
});

test('saldo previsto: o de hoje, menos o que falta pagar até o fim do mês', () => {
  const account = openAccount();
  launch(account, { cents: 3000, date: '2026-12-30' });
  launch(account, { cents: 9000, date: '2027-01-02' });
  const { balance, toPayCents } = monthOverview(account, '2026-12', { today });
  assert.deepEqual([balance.atEnd, toPayCents], [7000, 3000]);
  assert.equal(monthOverview(account, '2027-01', { today }).toPayCents, 9000);
});

test('o mês pode começar no dia do salário', () => {
  const account = openAccount();
  account.settings.prefs.financeMonthStartDay = 5;
  launch(account, { cents: 1000, date: '2026-12-04' });
  launch(account, { cents: 2000, date: '2026-12-05' });
  assert.equal(monthOverview(account, '2026-12', { today }).outCents, 2000);
  assert.equal(monthLimits(account.finance, account.settings.prefs, today).first, '2026-11');
});

test('limite de categoria: zero tira', () => {
  const { finance } = openAccount();
  setCategoryLimit(finance, 'Lazer', 5000);
  assert.deepEqual(finance.budgets, { Lazer: { cents: 5000 } });
  setCategoryLimit(finance, 'Lazer', 0);
  assert.deepEqual(finance.budgets, {});
});

test('compra em 3 vezes: a sobra vai na primeira, e apagar as próximas deixa as anteriores', () => {
  const account = openAccount();
  launch(account, { title: 'tênis', accountId: 'card', cents: 10000, times: 3 });
  const { tx } = account.finance;
  assert.deepEqual(
    tx.map(({ cents, date, desc }) => [cents, date, desc]),
    [
      [3334, '2026-12-23', 'Tênis (1/3)'],
      [3333, '2027-01-23', 'Tênis (2/3)'],
      [3333, '2027-02-23', 'Tênis (3/3)'],
    ],
  );
  removeEntries(account, tx[1].id, { now: context.now, withNext: true });
  assert.equal(account.finance.tx.length, 1);
  assert.equal(account.settings.prefs.trash[0].records.length, 2);
});

test('mudar um gasto pago para um dia que ainda vem deixa ele por pagar', () => {
  const account = openAccount();
  launch(account, { cents: 1000 });
  const [entry] = account.finance.tx;
  const draft = { type: 'out', title: 'Algo', cents: 1500, accountId: 'pf', category: 'Outros' };
  updateEntry(account, entry.id, { ...draft, date: '2026-12-29' }, context);
  assert.deepEqual([entry.cents, entry.paid, entry.settledDate], [1500, false, undefined]);
});

test('fatura: pagar uma parte e parcelar com juros', () => {
  const account = openAccount();
  launch(account, { accountId: 'card', cents: 30000, times: 3 });
  const card = account.finance.accounts[2];
  assert.equal(owedCents(account.finance, card, today), 30000);
  assert.deepEqual(
    laterInvoices(account.finance, card, today).map(({ cents }) => cents),
    [10000, 10000],
  );
  payInvoice(account, { cardId: 'card', fromId: 'pf', cents: 10000 }, context);
  assert.equal(owedCents(account.finance, card, today), 20000);
  const plan = {
    cardId: 'card',
    fromId: 'pf',
    cents: 20000,
    times: 2,
    installmentCents: 11000,
    firstDay: '2027-01-10',
  };
  splitInvoice(account, plan, context);
  assert.equal(owedCents(account.finance, card, today), 0);
  assert.deepEqual(
    account.finance.tx.slice(-2).map(({ cents, interestCents, date }) => [cents, interestCents, date]),
    [
      [11000, 1000, '2027-01-10'],
      [11000, 1000, '2027-02-10'],
    ],
  );
});

test('categoria: a folha mostra o mesmo valor da tela em Tudo, Pessoal e Empresa', () => {
  const account = openAccount();
  launch(account, { cents: 3000 });
  launch(account, { accountId: 'pj', cents: 7000 });
  setCategoryLimit(account.finance, 'Outros', 5000);
  for (const [scope, cents, limit] of [
    ['all', 10000, 5000],
    ['pf', 3000, 5000],
    ['pj', 7000, 0],
  ]) {
    const [shown] = monthOverview(account, '2026-12', { today, scope }).categories;
    assert.deepEqual([shown.cents, shown.limitCents], [cents, limit], scope);
    assert.equal(categoryHistory(account, 'Outros', '2026-12', scope).at(-1).cents, cents, scope);
    assert.equal(categoryLimit(account.finance, 'Outros', scope), limit, scope);
  }
});

test('conta fixa apagada num mês sai do saldo previsto', () => {
  const account = openAccount();
  launch(account, { title: 'internet', cents: 3000, date: '2026-12-28', monthly: true });
  const atEnd = () => monthOverview(account, '2026-12', { today }).balance?.atEnd;
  assert.equal(atEnd(), 7000);
  removeEntries(account, account.finance.tx[0].id, { now: context.now });
  assert.equal(atEnd(), 10000);
});

test('fatura parcelada: cada parcela espera em Falta pagar, e pagar tira da conta', () => {
  const account = openAccount();
  launch(account, { accountId: 'card', cents: 20000 });
  const plan = {
    cardId: 'card',
    fromId: 'pf',
    cents: 20000,
    times: 2,
    installmentCents: 11000,
    firstDay: '2026-12-28',
  };
  splitInvoice(account, plan, context);
  const toPay = () => monthOverview(account, '2026-12', { today }).toPay;
  assert.deepEqual(
    toPay().map(({ title, cents, day }) => [title, cents, day]),
    [['Fatura parcelada (1/2)', 11000, '2026-12-28']],
  );
  assert.deepEqual(
    upcomingBills(account, today).map(({ title }) => title),
    ['Fatura parcelada (1/2)', 'Fatura parcelada (2/2)'],
  );
  assert.equal(openBills(account, today).length, 2, 'o lembrete também conta');
  const before = balancesOf(account);
  toggleItem(account, toPay()[0], context);
  assert.deepEqual(
    balancesOf(account),
    { ...before, pf: before.pf - 11000, card: before.card + 10000 },
    'mil é de juros',
  );
  assert.deepEqual(toPay(), []);
});

test('fatura parcelada: a parcela paga no dia não marca a fatura como paga, e desmarcar não apaga nada', () => {
  const account = openAccount();
  account.tasks = [];
  account.habits = [];
  launch(account, { accountId: 'card', cents: 20000 });
  const plan = { cardId: 'card', fromId: 'pf', cents: 20000, times: 2, installmentCents: 10000, firstDay: today };
  splitInvoice(account, plan, { now: new Date('2026-12-20T12:00:00') });
  const shown = () => todayItems(account, { today }).map(({ title, done }) => [title, done]);
  assert.deepEqual(shown(), [['Fatura parcelada (1/2)', false]]);
  toggleItem(account, todayItems(account, { today })[0], context);
  assert.deepEqual(shown(), [['Fatura parcelada (1/2)', true]]);
  toggleItem(account, todayItems(account, { today })[0], context);
  assert.deepEqual(shown(), [['Fatura parcelada (1/2)', false]]);
  assert.equal(account.finance.tx.length, 3);
});

test('transferência: o saldo muda na hora, então o dia não pode ser um que ainda vem', () => {
  const draft = { type: 'tr', title: '', cents: 5000, accountId: 'pf', toAccountId: 'pj' };
  assert.equal(entryProblem({ ...draft, date: '2026-12-24' }, today)?.text, 'Escolha hoje ou um dia que já passou.');
  assert.equal(entryProblem({ ...draft, date: today }, today), null);
  assert.equal(entryProblem({ ...draft, date: '2026-11-30' }, today), null);
  assert.equal(entryProblem({ ...draft, date: '2026-12-24', isPending: true }, today), null, 'a parcela da fatura');
  assert.equal(
    entryProblem({ ...draft, date: today, toAccountId: 'pf' }, today)?.text,
    'Escolha duas contas diferentes.',
  );
  const bill = { ...draft, type: 'out', title: 'luz', date: '2026-12-24' };
  assert.equal(entryProblem(bill, today), null, 'gasto marcado fica em Falta pagar');
});

test('conta fixa: mudar vale para os próximos meses, e o que foi pago fica', () => {
  const account = openAccount();
  launch(account, { title: 'internet', cents: 10000, date: '2026-12-10', monthly: true });
  const [fixed] = account.finance.recurring;
  const draft = { desc: 'Internet', cents: 12000, day: 15, category: 'Moradia', accountId: 'pf', paused: false };
  saveFixed(account, fixed.id, { ...draft, payCode: ' 000201 ' }, context);
  const months = () => account.finance.tx.map(({ date, cents }) => `${date} ${cents}`).sort();
  assert.deepEqual(months(), ['2026-12-10 10000', '2027-01-15 12000', '2027-02-15 12000', '2027-03-15 12000']);
  assert.equal(fixed.payCode, '000201');
  saveFixed(account, fixed.id, { ...draft, paused: true, payCode: '' }, context);
  assert.deepEqual(months(), ['2026-12-10 10000']);
  assert.equal(fixed.payCode, undefined);
  saveFixed(account, fixed.id, { ...draft, payCode: '' }, { today: '2027-04-02', now: context.now });
  assert.deepEqual(months().slice(0, 2), ['2026-12-10 10000', '2027-04-15 12000'], 'os meses parados não voltam');
  removeFixed(account, fixed.id, context);
  assert.deepEqual(months(), ['2026-12-10 10000']);
});

test('conta: corrigir o saldo não mexe nos lançamentos, e apagar leva tudo para a lixeira', () => {
  const account = openAccount();
  launch(account, { cents: 3000 });
  saveAccount(account, 'pf', { name: ' Nubank ', type: 'checking', cents: 5000 }, context);
  const { everyday, business } = accountGroups(account.finance);
  assert.deepEqual([everyday.items[0].account.name, everyday.cents, business.cents], ['Nubank', 5000, 0]);
  assert.equal(account.finance.tx.length, 1);
  removeAccount(account, 'pf', context.now);
  assert.deepEqual([account.finance.accounts.length, account.finance.tx.length], [2, 0]);
});

test('conta: sem mexer no saldo, mudar o nome deixa o saldo como está', () => {
  const account = openAccount();
  account.finance.accounts.push({ id: 'poupar', name: 'Tesouro', type: 'investment', initialCents: 5000 });
  launch(account, { cents: 12000 });
  launch(account, { accountId: 'card', cents: 3000 });
  payInvoice(account, { cardId: 'card', fromId: 'pj', cents: 8000 }, context);
  launch(account, { type: 'tr', title: '', accountId: 'pj', toAccountId: 'poupar', cents: 1000 });
  const before = balancesOf(account);
  assert.deepEqual(before, { pf: -2000, pj: -9000, card: 5000, poupar: 6000 }, 'o cartão tem crédito a favor');
  for (const { id, type } of account.finance.accounts) saveAccount(account, id, { name: `${id} novo`, type }, context);
  assert.deepEqual(balancesOf(account), before);
  assert.deepEqual(account.finance.accounts.at(-1).balances, { '2026-12': 6000 }, 'o mês guarda o saldo de verdade');
  // Dizer quanto deve continua valendo.
  saveAccount(account, 'card', { name: 'Cartão', type: 'credit', cents: 700 }, context);
  assert.equal(balancesOf(account).card, -700);
});

test('MEI: teto, DAS lançado e DAS marcado à mão', () => {
  const account = openAccount();
  launch(account, { type: 'in', title: 'nota', accountId: 'pj', cents: 810000, date: '2026-12-01' });
  launch(account, { title: 'DAS', accountId: 'pj', cents: 8605, date: '2026-12-20' });
  const view = () => meiOverview(account, 2026, today);
  assert.deepEqual([view().percent, view().roomCents], [10, 7290000]);
  assert.equal(view().dasMonths[11].paid, true);
  toggleDas(account, '2026-03', today);
  assert.equal(view().dasMonths[2].paid, true);
  toggleDas(account, '2026-03', today);
  assert.equal(view().dasMonths[2].paid, false);
});

test('extrato: repetido vem desligado, fatura vira transferência e a categoria vale para o mesmo lugar', () => {
  const account = openAccount();
  launch(account, { title: 'Padaria', cents: 1200, date: '2026-12-21' });
  const csv = [
    'Data;Descrição;Valor',
    '21/12/2026;Padaria;-12,00',
    '22/12/2026;Loja Azul;-50,00',
    '22/12/2026;Pagamento de fatura;-80,00',
    '20/12/2026;Loja Azul;-10,00',
  ].join('\n');
  const statement = readStatement(account, new TextEncoder().encode(csv).buffer, 'extrato.csv');
  const row = (title, cents) => statement.rows.find((other) => other.title === title && other.cents === cents);
  assert.equal(row('Padaria', 1200).isOn, false);
  chooseCategory(statement, row('Loja Azul', 5000).id, 'Compras');
  assert.equal(row('Loja Azul', 1000).category, 'Compras');
  importStatement(account, statement, context);
  const added = account.finance.tx.slice(1);
  assert.deepEqual(added.map(({ type }) => type).sort(), ['out', 'out', 'tr']);
  assert.equal(added.find(({ type }) => type === 'tr').toAccountId, 'card');
});

test('a categoria repete a última escolha para o mesmo nome', () => {
  const account = openAccount();
  assert.equal(guessCategory(account, 'mercado', 'out'), 'Alimentação');
  launch(account, { title: 'Mercado', cents: 100, category: 'Lazer' });
  assert.equal(guessCategory(account, 'mercado', 'out'), 'Lazer');
});

test('a categoria muda sozinha, sem mexer no resto, e transferência não tem', () => {
  const { account } = sampleAccount('2026-12-22', { withPast: true });
  const own = (id) => account.finance.tx.find((tx) => tx.id === id);
  const before = structuredClone(own('mercado'));
  setEntryCategory(account, 'mercado', 'Lazer');
  assert.deepEqual(own('mercado'), { ...before, category: 'Lazer' });
  setEntryCategory(account, 'mercado', '');
  assert.equal(own('mercado').category, 'Lazer');
  account.finance.tx.push({ id: 'tr', type: 'tr', category: 'Transferência' });
  setEntryCategory(account, 'tr', 'Lazer');
  assert.equal(own('tr').category, 'Transferência');
  assert.equal(categoryChoices(account.settings, 'out', 'Antiga')[0], 'Antiga');
  assert.ok(!categoryChoices(account.settings, 'out', 'Lazer').slice(1).includes(undefined));
});
