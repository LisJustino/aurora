// Finanças em Mês e Planos: orçamento total, parcelas, "parece fixo" e categoria "como da última vez".
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  fixedCandidates,
  installmentLabel,
  lastCategoryFor,
  normalizeMonthBudgetCents,
  normalizeNotFixedKeys,
  totalBudgetStatus,
} from '../src/js/features/finance/month-plans.js';
import { capturePreviewSentence } from '../src/js/features/capture/examples.js';

const tx = (id, desc, date, cents, extra = {}) => ({ id, type: 'out', desc, date, cents, category: 'Lazer', ...extra });

test('orçamento total do mês', () => {
  assert.equal(totalBudgetStatus(500, null), null);
  assert.equal(totalBudgetStatus(500, 0), null);
  const ok = totalBudgetStatus(150000, 200000);
  assert.equal(ok.passed, false);
  assert.equal(ok.remaining, 50000);
  const over = totalBudgetStatus(250000, 200000);
  assert.equal(over.passed, true);
  assert.equal(over.over, 50000);
  assert.equal(normalizeMonthBudgetCents(300000), 300000);
  assert.equal(normalizeMonthBudgetCents(-1), null);
  assert.equal(normalizeMonthBudgetCents(1.5), null);
  assert.equal(normalizeMonthBudgetCents('300000'), null);
});

test('parcela na linha', () => {
  const summary = { installments: new Array(10).fill({}), selectedIndex: 2 };
  assert.equal(installmentLabel(summary), 'Parcela 3 de 10');
  assert.equal(installmentLabel(null), '');
});

test('gasto que parece fixo', () => {
  const list = [
    tx('a1', 'Streaming', '2026-10-05', 3990),
    tx('a2', 'Streaming', '2026-11-05', 3990),
    tx('a3', 'Streaming', '2026-12-05', 3990),
    // valor muito diferente: não é fixo
    tx('b1', 'Mercado', '2026-11-03', 20000),
    tx('b2', 'Mercado', '2026-12-03', 52000),
    // um mês só
    tx('c1', 'Cinema', '2026-12-01', 4000),
    // meses sem ser seguidos
    tx('d1', 'Dentista', '2026-09-10', 15000),
    tx('d2', 'Dentista', '2026-12-10', 15000),
    // já é fixo (recId) ou parcela (groupId)
    tx('e1', 'Academia', '2026-11-02', 9900, { recId: 'r1' }),
    tx('e2', 'Academia', '2026-12-02', 9900, { recId: 'r1' }),
    tx('f1', 'Celular (1/10)', '2026-11-15', 30000, { groupId: 'g' }),
    tx('f2', 'Celular (2/10)', '2026-12-15', 30000, { groupId: 'g' }),
  ];
  const found = fixedCandidates(list, { todayIso: '2026-12-11' });
  assert.deepEqual(
    found.map((item) => [item.desc, item.months, item.latestId, item.day]),
    [['Streaming', 3, 'a3', 5]],
  );
  // "Não é fixo" não pergunta de novo; fixo já cadastrado com o mesmo nome também não.
  assert.equal(fixedCandidates(list, { todayIso: '2026-12-11', notFixed: ['streaming'] }).length, 0);
  assert.equal(
    fixedCandidates(list, { todayIso: '2026-12-11', recurring: [{ type: 'out', desc: 'Streaming' }] }).length,
    0,
  );
  assert.deepEqual(normalizeNotFixedKeys(['a', 'a', '', 5, 'b']), ['a', 'b']);
  assert.deepEqual(normalizeNotFixedKeys('x'), []);
});

test('categoria como da última vez, aprendendo com a troca', () => {
  const list = [
    tx('1', 'Uber', '2026-11-01', 2300, { category: 'Transporte', createdAt: 1 }),
    tx('2', 'uber', '2026-12-01', 2500, { category: 'Trabalho', createdAt: 2 }),
    tx('3', 'Uber #viagem', '2026-10-01', 2000, { category: 'Lazer', createdAt: 3 }),
  ];
  assert.equal(lastCategoryFor(list, 'UBER', 'out'), 'Trabalho');
  assert.equal(lastCategoryFor(list, 'Uber', 'in'), '');
  assert.equal(lastCategoryFor(list, 'Táxi', 'out'), '');
  assert.match(
    capturePreviewSentence({ kind: 'finance', entryKind: 'out', cents: 2300, category: 'Trabalho', fromLast: true }),
    /em Trabalho\. Como da última vez\.$/,
  );
  assert.doesNotMatch(
    capturePreviewSentence({ kind: 'finance', entryKind: 'out', cents: 2300, category: 'Trabalho' }),
    /última vez/,
  );
});
