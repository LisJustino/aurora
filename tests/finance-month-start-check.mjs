// Finanças: mês começando no dia do salário (período, Mês, limites e relatório).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  financeMonthDays,
  financeMonthOf,
  financeMonthRange,
  normalizeFinanceMonthStartDay,
} from '../src/js/features/finance/period.js';
import { dailyBudgetRoom, expenseBudgetByCategory, monthStats } from '../src/js/features/finance/calculations.js';
import { budgetReport } from '../src/js/features/finance/budget-insights.js';
import { monthBudgetProgress } from '../src/js/features/planning/week-finance.js';
import { shiftMonth } from '../src/js/utils/dates.js';

const out = (id, date, cents, category = 'Mercado') => ({
  id,
  type: 'out',
  date,
  cents,
  category,
  accountId: 'a',
});
const tx = [
  out('1', '2026-12-04', 1000),
  out('2', '2026-12-05', 2000),
  out('3', '2027-01-04', 3000),
  out('4', '2027-01-05', 4000),
];
const account = () => ({ id: 'a', type: 'checking' });

test('o dia vira um número de 1 a 31; o resto volta para 1', () => {
  assert.equal(normalizeFinanceMonthStartDay(5), 5);
  assert.equal(normalizeFinanceMonthStartDay('31'), 31);
  for (const value of [0, 32, 2.5, null, 'x']) assert.equal(normalizeFinanceMonthStartDay(value), 1);
});

test('o mês leva o nome de quando começa', () => {
  assert.equal(financeMonthOf('2026-12-04', 5), '2026-11');
  assert.equal(financeMonthOf('2026-12-05', 5), '2026-12');
  assert.equal(financeMonthOf('2027-01-04', 5), '2026-12');
  assert.equal(financeMonthOf('2026-12-04', 1), '2026-12');
  assert.deepEqual(financeMonthRange('2026-12', 5), {
    from: '2026-12-05',
    to: '2027-01-04',
  });
  assert.deepEqual(financeMonthRange('2026-12', 1), {
    from: '2026-12-01',
    to: '2026-12-31',
  });
});

test('dia 31 cai no último dia dos meses curtos, sem buraco entre os meses', () => {
  assert.deepEqual(financeMonthRange('2027-01', 31), {
    from: '2027-01-31',
    to: '2027-02-27',
  });
  assert.deepEqual(financeMonthRange('2027-02', 31), {
    from: '2027-02-28',
    to: '2027-03-30',
  });
  assert.equal(financeMonthOf('2027-02-28', 31), '2027-02');
  assert.equal(financeMonthOf('2027-02-27', 31), '2027-01');
});

test('dias do mês e quantos faltam', () => {
  assert.deepEqual(financeMonthDays('2026-12', 5, '2026-12-11'), {
    total: 31,
    left: 25,
  });
  assert.deepEqual(financeMonthDays('2026-12', 5, '2027-01-04'), {
    total: 31,
    left: 1,
  });
  assert.deepEqual(financeMonthDays('2026-12', 1, '2026-12-11'), {
    total: 31,
    left: 21,
  });
  assert.equal(financeMonthDays('2026-12', 5, '2027-02-01').left, 0);
});

test('Mês, limites e orçamento seguem o período', () => {
  assert.equal(monthStats(tx, '2026-12', account, 5).outAll, 5000);
  assert.equal(monthStats(tx, '2026-12', account).outAll, 3000);
  assert.deepEqual(expenseBudgetByCategory(tx, '2026-12', '2026-12-20', 5).total, [['Mercado', 5000]]);
  const room = dailyBudgetRoom({ Mercado: { cents: 10000 } }, tx, '2026-12', '2026-12-11', 5);
  assert.equal(room.spentCents, 5000);
  assert.equal(room.daysLeft, 25);
  assert.equal(monthBudgetProgress(tx, { Mercado: { cents: 10000 } }, '2026-12', undefined, 5).spent, 5000);
});

test('o relatório compara os mesmos dias do mês anterior', () => {
  const rows = [out('a', '2026-11-05', 1000), out('b', '2026-11-06', 9000), out('c', '2026-12-05', 1000)];
  const items = budgetReport({
    transactions: rows,
    month: '2026-12',
    previousMonth: '2026-11',
    throughDay: 1,
    accountForId: account,
    shiftMonth,
    startDay: 5,
  });
  assert.ok(items.some((item) => item.text === 'Despesas parecidas no mesmo período do mês anterior.'));
});
