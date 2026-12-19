import assert from 'node:assert/strict';
import { accountBalance, accountForecastOn, cardInfo, cardStatements } from '../src/js/features/finance/calculations.js';
import { buildCashflowForecast } from '../src/js/features/finance/cashflow-forecast.js';
import { addMonths, pk, shiftMonth } from '../src/js/utils/dates.js';

const card = { id: 'c', type: 'credit', initialCents: 0, closingDay: 3, dueDay: 10 };
const bank = { id: 'b', type: 'checking', initialCents: 300000 };
const buy = (id, date, cents) => ({ id, type: 'out', accountId: 'c', date, cents, paid: true });
const statements = (tx, account = card) =>
  cardStatements({ tx }, account, '2026-12-05', { shiftMonth, parseDate: pk }).payable.map((s) => [s.dueDate, s.cents]);
const forecast = (tx) =>
  buildCashflowForecast({ accounts: [bank, card], transactions: tx, asOfDate: '2026-12-05', horizonDays: 60 })
    .eventDays.flatMap((day) => day.items.map((item) => [item.date, -item.deltaCents]));

const closedAndOpen = [buy('1', '2026-11-20', 10000), buy('2', '2026-12-04', 5000)];
const expected = [
  ['2026-12-10', 10000],
  ['2027-01-10', 5000],
];
assert.deepEqual(statements(closedAndOpen), expected, 'a fatura fechada não some depois do fechamento');
assert.deepEqual(forecast(closedAndOpen), expected);

const parcels = Array.from({ length: 10 }, (_, i) => buy(`p${i}`, addMonths('2026-11-20', i), 10000));
assert.deepEqual(forecast(parcels), [
  ['2026-12-10', 10000],
  ['2027-01-10', 10000],
]);

const payment = { id: 'pg', type: 'tr', accountId: 'b', toAccountId: 'c', cents: 12000, date: '2026-12-05', paid: true };
assert.deepEqual(statements([...closedAndOpen, payment]), [['2027-01-10', 3000]], 'o excedente abate a aberta');
assert.deepEqual(statements([], { ...card, initialCents: -7000 }), [['2026-12-10', 7000]]);

const pending = [{ id: 'x', type: 'out', accountId: 'b', date: '2026-12-20', cents: 40000, paid: false }];
assert.equal(accountForecastOn(bank, pending, '2026-12-31'), 260000, 'previsto conta os pendentes');

const subscription = ['2026-12-01', '2027-01-01', '2027-02-01'].map((date, i) => ({
  ...buy(`s${i}`, date, 5000),
  recId: 'r',
}));
const limit = cardInfo({ tx: subscription }, { ...card, limitCents: 100000 }, '2026-12-05', {
  shiftMonth,
  parseDate: pk,
  accountBalance: (account) => accountBalance(account, subscription),
});
assert.equal(limit.used, 5000, 'assinatura futura não consome o limite');
