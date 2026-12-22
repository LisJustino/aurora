// O limite da categoria principal pode somar as subcategorias, sem contar o mesmo gasto duas vezes.
import assert from 'node:assert/strict';
import { budgetSpent, countedBudgets, groupBudgetTotals } from '../src/js/features/finance/budget-scope.js';
import { budgetReport, normalizeBudgetSettings } from '../src/js/features/finance/budget-insights.js';
import { dailyBudgetRoom } from '../src/js/features/finance/calculations.js';
import { monthBudgetProgress } from '../src/js/features/planning/week-finance.js';

const totals = [['Alimentação > Mercado', 60000], ['Alimentação', 30000], ['Alimentação extra', 100], ['Lazer', 5000]];
const on = { Alimentação: { subs: true } };
assert.equal(budgetSpent(totals, on, 'Alimentação'), 90000);
assert.equal(budgetSpent(totals, {}, 'Alimentação'), 30000);
assert.equal(budgetSpent(totals, on, 'Alimentação > Mercado'), 60000);

const budgets = { Alimentação: { cents: 80000 }, 'Alimentação > Mercado': { cents: 50000 }, Lazer: { cents: 10000 } };
assert.deepEqual(countedBudgets(budgets, on).map(([name]) => name), ['Alimentação', 'Lazer']);
assert.equal(countedBudgets(budgets, {}).length, 3);
assert.deepEqual(groupBudgetTotals(totals, budgets, on), [['Alimentação', 90000], ['Lazer', 5000], ['Alimentação extra', 100]]);
assert.deepEqual(groupBudgetTotals(totals, budgets, {}), [totals[0], totals[1], totals[3], totals[2]]);

const tx = totals.map(([category, cents], index) => ({ id: `${index}`, type: 'out', category, cents, date: '2026-12-10', paid: true }));
const progress = monthBudgetProgress(tx, budgets, '2026-12', undefined, 1, on);
assert.deepEqual([progress.limit, progress.spent, progress.over], [90000, 95000, ['Alimentação', 'Alimentação > Mercado']]);
assert.equal(monthBudgetProgress(tx, budgets, '2026-12').spent, 95000);
const room = dailyBudgetRoom(budgets, tx, '2026-12', '2026-12-10', 1, on);
assert.deepEqual([room.limitCents, room.spentCents], [90000, 95000]);
const report = budgetReport({ transactions: tx, budgets: { Alimentação: { cents: 80000 } }, settings: on, month: '2026-12', previousMonth: '2026-11' });
assert.ok(report.some((item) => item.text === 'Acima do limite: Alimentação.'));

assert.deepEqual(normalizeBudgetSettings({ A: { subs: true }, 'A > B': { subs: true }, C: { subs: 'sim' } }), {
  A: { alertPct: 80, pinned: false, subs: true },
});
console.log('budget-scope-check: ok');
