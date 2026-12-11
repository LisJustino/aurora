import assert from 'node:assert/strict';
import { RelationalAccountStore } from '../src/js/data/relational-account-store.js';
import {
  backFromDialog,
  balanceHistory,
  collectFinanceExtras,
  normalizeBack,
  normalizeBalances,
  normalizePayCode,
  splitBack,
  withFinanceExtras,
  withMonthBalance,
} from '../src/js/features/finance/extras.js';
import { parseMoney } from '../src/js/utils/currency.js';

// Código do boleto ou Pix
assert.equal(normalizePayCode('  0001 2345\n6789  '), '0001 2345 6789');
assert.equal(normalizePayCode(42), '');
assert.equal(normalizePayCode('x'.repeat(700)).length, 600);

// Vai voltar e Dividir
assert.deepEqual(normalizeBack({ cents: 500, from: ' Ana ', done: true }, 1000), {
  cents: 500,
  from: 'Ana',
  done: true,
});
assert.equal(normalizeBack({ cents: 1500 }, 1000), null);
assert.equal(normalizeBack({ cents: 0 }, 1000), null);
assert.deepEqual(normalizeBack({ cents: 300, people: 1 }, 1000), { cents: 300 });
assert.equal(splitBack(1000, 3), 666);
assert.equal(splitBack(1000, 2), 500);
assert.equal(splitBack(1, 2), 0);
assert.deepEqual(backFromDialog({ backMode: '' }, 1000, parseMoney), { back: null });
assert.deepEqual(backFromDialog({ backMode: 'split', backPeople: '4', backFrom: 'Turma' }, 10000, parseMoney), {
  back: { cents: 7500, from: 'Turma', people: 4 },
});
assert.ok(backFromDialog({ backMode: 'split', backPeople: '1' }, 10000, parseMoney).error);
assert.deepEqual(backFromDialog({ backMode: 'back', backAmount: '25,50', backFrom: 'Bia' }, 10000, parseMoney), {
  back: { cents: 2550, from: 'Bia' },
});
assert.ok(backFromDialog({ backMode: 'back', backAmount: '200,00' }, 10000, parseMoney).error);
assert.deepEqual(backFromDialog({ backMode: 'back', backAmount: '10,00', backDone: true }, 10000, parseMoney), {
  back: { cents: 1000, done: true },
});

// Saldo do investimento por mês
assert.deepEqual(normalizeBalances({ '2026-12': 1000, '2026-11': 900, bad: 1, '2026-13': 5, '2026-10': 1.5 }), {
  '2026-11': 900,
  '2026-12': 1000,
});
assert.equal(normalizeBalances({}), null);
assert.deepEqual(withMonthBalance({ '2026-11': 900 }, '2026-12', 1100), { '2026-11': 900, '2026-12': 1100 });
assert.deepEqual(withMonthBalance({ '2026-12': 900 }, '2026-12', 1100), { '2026-12': 1100 });
assert.deepEqual(balanceHistory({ '2026-10': 800, '2026-11': 900, '2026-12': 850 }), [
  { month: '2026-12', cents: 850, delta: -50 },
  { month: '2026-11', cents: 900, delta: 100 },
  { month: '2026-10', cents: 800, delta: null },
]);
assert.equal(balanceHistory(null).length, 0);

// Coleta e volta: só os campos válidos, e saldo mensal só em conta de investimento.
const extras = collectFinanceExtras({
  tx: [
    { id: 'a', cents: 1000, back: { cents: 400, from: 'Ana' } },
    { id: 'b', cents: 1000, back: { cents: 4000 } },
    { id: 'c', cents: 1000 },
  ],
  recurring: [
    { id: 'r', payCode: 'PIX123' },
    { id: 's', payCode: '   ' },
  ],
  accounts: [
    { id: 'i', type: 'investment', balances: { '2026-12': 5000 } },
    { id: 'k', type: 'checking', balances: { '2026-12': 5000 } },
  ],
});
assert.deepEqual(extras, {
  tx: { a: { back: { cents: 400, from: 'Ana' } } },
  recurring: { r: { payCode: 'PIX123' } },
  accounts: { i: { balances: { '2026-12': 5000 } } },
});
assert.deepEqual(withFinanceExtras({ id: 'a', cents: 1000 }, 'tx', extras), {
  id: 'a',
  cents: 1000,
  back: { cents: 400, from: 'Ana' },
});
assert.deepEqual(withFinanceExtras({ id: 'a', cents: 300 }, 'tx', extras), { id: 'a', cents: 300 });
assert.deepEqual(withFinanceExtras({ id: 'z' }, 'recurring', extras), { id: 'z' });
assert.deepEqual(withFinanceExtras({ id: 'r' }, 'recurring', null), { id: 'r' });

// Ida e volta pelo banco relacional: os extras vão nas preferências e voltam para cada registro.
const userId = 'c8f73ed5-b6d6-4f4a-9c4a-93cbcb7477ac';
const versionStamp = '2026-12-11T12:00:00.000Z';
const writes = [];
const client = {
  async rpc(name, args) {
    writes.push({ name, args });
    return {
      data: args.p_changes.map(({ table, rows }) => ({
        table,
        rows: rows.map((row) => ({
          id: table === 'profiles' || table === 'user_settings' ? `stored-${table}` : row.id,
          user_id: row.user_id,
          updated_at: versionStamp,
        })),
      })),
      error: null,
    };
  },
};
const state = {
  settings: { profile: { name: 'Pessoa' }, areas: { finances: true }, lists: [], cats: { out: [], in: [] }, prefs: {} },
  tasks: [],
  habits: [],
  finance: {
    accounts: [
      { id: 'acc-1', name: 'Conta', type: 'checking', initialCents: 0 },
      {
        id: 'inv-1',
        name: 'Investimentos',
        type: 'investment',
        initialCents: 5000,
        balances: { '2026-11': 4800, '2026-12': 5000 },
      },
    ],
    tx: [
      {
        id: 'tx-back',
        type: 'out',
        accountId: 'acc-1',
        cents: 9000,
        date: '2026-12-10',
        desc: 'Jantar',
        category: 'Alimentação',
        back: { cents: 6000, from: 'Amigos', people: 3 },
      },
      {
        id: 'tx-plain',
        type: 'out',
        accountId: 'acc-1',
        cents: 500,
        date: '2026-12-10',
        desc: 'Café',
        category: 'Alimentação',
      },
    ],
    budgets: {},
    goals: [],
    recurring: [
      {
        id: 'rec-light',
        type: 'out',
        accountId: 'acc-1',
        cents: 12000,
        day: 15,
        startYM: '2026-12',
        category: 'Moradia',
        desc: 'Luz',
        payCode: '83620000001 20000000000',
      },
    ],
  },
  cycle: [],
  cycleLog: {},
  weight: [],
};
await new RelationalAccountStore(client, userId).save(state);
const changeByTable = new Map(writes[0].args.p_changes.map((change) => [change.table, change.rows]));
const settingsRow = changeByTable.get('user_settings')[0];
assert.deepEqual(Object.keys(settingsRow.preferences.financeExtras).sort(), ['accounts', 'recurring', 'tx']);
const loadClient = {
  from(table) {
    return {
      select() {
        return this;
      },
      async range() {
        return { data: changeByTable.get(table) || [], error: null };
      },
    };
  },
};
const loaded = await new RelationalAccountStore(loadClient, userId).load();
const byId = (list, id) => list.find((item) => item.id === id);
assert.deepEqual(byId(loaded.finance.tx, 'tx-back').back, { cents: 6000, from: 'Amigos', people: 3 });
assert.equal(byId(loaded.finance.tx, 'tx-plain').back, undefined);
assert.equal(byId(loaded.finance.recurring, 'rec-light').payCode, '83620000001 20000000000');
assert.deepEqual(byId(loaded.finance.accounts, 'inv-1').balances, { '2026-11': 4800, '2026-12': 5000 });
assert.equal(byId(loaded.finance.accounts, 'acc-1').balances, undefined);
assert.equal(Object.hasOwn(loaded.settings.prefs, 'financeExtras'), false);

console.log('finance-extras-check: all checks passed');
