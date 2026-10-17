
import { filterValidRecords, isPlainObject, validateFinanceReferences } from '../src/js/core/data-integrity.js';
import { runStorageTransaction } from '../src/js/core/backup-transaction.js';
import { parseMoney } from '../src/js/utils/currency.js';
import { isDay } from '../src/js/utils/dates.js';
import { resolveRoute } from '../src/js/core/router.js';
import { actionNeedsProfileSetup, PROFILE_ACCESS_FORMS } from '../src/js/core/access-control.js';
import {
  accountBalance,
  monthStats,
  netAccountBalance,
} from '../src/js/features/finance/calculations.js';

const results = [];

const test = (name, run) => {
  try {
    run();
    results.push({ name, passed: true });
  } catch (error) {
    results.push({
      name,
      passed: false,
      message: error instanceof Error ? error.message : String(error),
    });
  }
};

const equal = (actual, expected) => {
  if (actual !== expected) {
    throw new Error(
      `Esperado ${JSON.stringify(expected)}, recebido ${JSON.stringify(actual)}.`,
    );
  }
};

const truthy = (value) => {
  if (!value) throw new Error('Esperava um valor verdadeiro.');
};

const falsy = (value) => {
  if (value) throw new Error('Esperava um valor falso.');
};


test('transação de backup persiste todas as chaves em caso de sucesso', () => {
  const storage = new Map([['a', 'antigo-a'], ['b', 'antigo-b']]);
  const result = runStorageTransaction({
    keys: ['a', 'b'],
    readRaw: (key) => storage.has(key) ? storage.get(key) : null,
    writeRaw: (key, value) => storage.set(key, value),
    removeRaw: (key) => storage.delete(key),
    persist: (key) => {
      storage.set(key, `novo-${key}`);
      return true;
    },
  });

  equal(result.ok, true);
  equal(storage.get('a'), 'novo-a');
  equal(storage.get('b'), 'novo-b');
});

test('transação restaura os valores anteriores quando uma gravação falha', () => {
  const storage = new Map([['a', 'antigo-a'], ['b', 'antigo-b']]);
  const result = runStorageTransaction({
    keys: ['a', 'b'],
    readRaw: (key) => storage.has(key) ? storage.get(key) : null,
    writeRaw: (key, value) => storage.set(key, value),
    removeRaw: (key) => storage.delete(key),
    persist: (key) => {
      if (key === 'a') storage.set(key, 'novo-a');
      if (key === 'b') return false;
      return true;
    },
  });

  equal(result.ok, false);
  equal(result.rollbackFailed, false);
  equal(storage.get('a'), 'antigo-a');
  equal(storage.get('b'), 'antigo-b');
});

test('transação identifica quando o próprio rollback falha', () => {
  const storage = new Map([['a', 'antigo-a'], ['b', 'antigo-b']]);
  const result = runStorageTransaction({
    keys: ['a', 'b'],
    readRaw: (key) => storage.get(key),
    writeRaw: (key, value) => {
      if (key === 'a') throw new Error('Rollback simulado');
      storage.set(key, value);
    },
    removeRaw: (key) => storage.delete(key),
    persist: (key) => {
      if (key === 'a') storage.set(key, 'novo-a');
      if (key === 'b') return false;
      return true;
    },
  });

  equal(result.ok, false);
  equal(result.rollbackFailed, true);
});

test('reconhece objetos simples e rejeita formatos incompatíveis', () => {
  truthy(isPlainObject({ value: 1 }));
  equal(isPlainObject([]), false);
  equal(isPlainObject(null), false);
});

test('aceita objetos sem protótipo e rejeita instâncias de classes nativas', () => {
  truthy(isPlainObject(Object.create(null)));
  falsy(isPlainObject(new Date()));
  falsy(isPlainObject(new Map()));
});

test('filtra registros inválidos e informa a quantidade preservada', () => {
  const result = filterValidRecords(
    [{ id: 'a' }, null, { id: 'b' }],
    (entry) => isPlainObject(entry) && typeof entry.id === 'string',
  );

  equal(result.records.length, 2);
  equal(result.rejectedCount, 1);
  equal(filterValidRecords({}, () => true).rejectedCount, 1);
});

test('preserva referências válidas e conta todos os registros rejeitados', () => {
  const valid = { id: 'valid' };
  const result = filterValidRecords(
    [valid, null, {}, { id: 1 }, valid],
    (entry) => isPlainObject(entry) && typeof entry.id === 'string',
  );

  equal(result.records.length, 2);
  equal(result.records[0], valid);
  equal(result.records[1], valid);
  equal(result.rejectedCount, 3);
});

test('converte valores monetários brasileiros para centavos exatos', () => {
  equal(parseMoney('0,10'), 10);
  equal(parseMoney('1.234,56'), 123456);
  equal(parseMoney('10.000,00'), 1000000);
});

test('rejeita valores monetários inválidos ou fora do intervalo seguro', () => {
  truthy(Number.isNaN(parseMoney('1.234,567')));
  truthy(Number.isNaN(parseMoney('R$')));
  truthy(Number.isNaN(parseMoney('90071992547409,92')));
});

test('aceita sinais, espaços e decimais válidos em valores monetários', () => {
  equal(parseMoney(' R$ 1.234,56 '), 123456);
  equal(parseMoney('-10,50'), -1050);
  equal(parseMoney('+10,5'), 1050);
  equal(parseMoney('1.25'), 125);
});

test('valida datas civis incluindo anos bissextos', () => {
  truthy(isDay('2024-02-29'));
  equal(isDay('2025-02-29'), false);
  equal(isDay('2024-13-01'), false);
});

test('rejeita datas com formato incorreto ou dias inexistentes', () => {
  falsy(isDay('2024-2-01'));
  falsy(isDay('2024-04-31'));
  falsy(isDay('2024/04/30'));
  falsy(isDay(''));
  falsy(isDay(null));
});

test('mantém os aliases e limita rotas desconhecidas a Início', () => {
  const routes = new Set(['inicio', 'planejar', 'config']);

  equal(resolveRoute('estudos', routes).route, 'planejar');
  equal(resolveRoute('estudos', routes).focusActive, true);
  equal(resolveRoute('pessoal', routes).replaceHash, 'inicio');
  equal(resolveRoute('perfil', routes).route, 'config');
  equal(resolveRoute('perfil', routes).replaceHash, 'config');
  equal(resolveRoute('academia', routes).route, 'inicio');
  equal(resolveRoute('academia', routes).replaceHash, 'inicio');
  equal(resolveRoute('invalida', routes).route, 'inicio');
});

test('calcula saldos em centavos e exclui cartão do saldo líquido', () => {
  const checking = { id: 'checking', type: 'checking', initialCents: 10000 };
  const cash = { id: 'cash', type: 'cash', initialCents: 1000 };
  const card = { id: 'card', type: 'credit', initialCents: 0 };

  const transactions = [
    { type: 'in', accountId: 'checking', cents: 5000, paid: true },
    { type: 'out', accountId: 'checking', cents: 1250, paid: true },
    {
      type: 'tr',
      accountId: 'checking',
      toAccountId: 'cash',
      cents: 2000,
      paid: true,
    },
    { type: 'out', accountId: 'card', cents: 3000, paid: true },
  ];

  equal(accountBalance(checking, transactions), 11750);
  equal(accountBalance(cash, transactions), 3000);
  equal(accountBalance(card, transactions), -3000);
  equal(netAccountBalance([checking, cash, card], transactions), 14750);
});

test('ignora lançamentos pendentes no saldo das contas', () => {
  const account = { id: 'checking', type: 'checking', initialCents: 10000 };
  const transactions = [
    { type: 'in', accountId: 'checking', cents: 5000, paid: false },
    { type: 'out', accountId: 'checking', cents: 2000, paid: false },
    { type: 'out', accountId: 'checking', cents: 1000, paid: true },
  ];

  equal(accountBalance(account, transactions), 9000);
});

test('resume mensal distingue transferência e compra no cartão', () => {
  const accounts = [
    { id: 'checking', type: 'checking' },
    { id: 'card', type: 'credit' },
  ];

  const transactions = [
    {
      type: 'in',
      date: '2026-10-01',
      cents: 10000,
      paid: true,
      accountId: 'checking',
    },
    {
      type: 'out',
      date: '2026-10-02',
      cents: 2500,
      paid: true,
      accountId: 'checking',
    },
    {
      type: 'out',
      date: '2026-10-03',
      cents: 1500,
      paid: true,
      accountId: 'card',
    },
    {
      type: 'tr',
      date: '2026-10-04',
      cents: 5000,
      paid: true,
      accountId: 'checking',
    },
  ];

  const summary = monthStats(
    transactions,
    '2026-10',
    (id) => accounts.find((account) => account.id === id),
  );

  equal(summary.inAll, 10000);
  equal(summary.outAll, 4000);
  equal(summary.outPaid, 2500);
  equal(summary.cardOut, 1500);
  equal(summary.tx.length, 3);
});

test('validateFinanceReferences rejeita referencias financeiras invalidas', () => {
  const finance = {
    accounts: [{ id: 'a' }, { id: 'b' }],
    tx: [
      { id: 'ok', type: 'out', accountId: 'a' },
      { id: 'missing-source', type: 'out', accountId: 'missing' },
      { id: 'missing-destination', type: 'tr', accountId: 'a', toAccountId: 'missing' },
      { id: 'same-account', type: 'tr', accountId: 'a', toAccountId: 'a' }
    ],
    recurring: [
      { id: 'valid-recurring', accountId: 'b' },
      { id: 'missing-recurring', accountId: 'missing' }
    ]
  };

  const result = validateFinanceReferences(finance);

  equal(result.invalidCount, 4);
  equal(result.value.tx.length, 1);
  equal(result.value.recurring.length, 1);

  // A validacao nao deve modificar o objeto recebido.
  equal(finance.tx.length, 4);
  equal(finance.recurring.length, 2);
});

test('validateFinanceReferences preserva referencias financeiras validas', () => {
  const finance = {
    accounts: [{ id: 'a' }, { id: 'b' }],
    tx: [
      { id: 'expense', type: 'out', accountId: 'a' },
      { id: 'transfer', type: 'tr', accountId: 'a', toAccountId: 'b' }
    ],
    recurring: [{ id: 'monthly', accountId: 'b' }]
  };

  const result = validateFinanceReferences(finance);

  equal(result.invalidCount, 0);
  equal(result.value.tx.length, 2);
  equal(result.value.recurring.length, 1);
});

test('tarefas e categorias financeiras nao exigem configuracao do perfil', () => {
  const taskActions = [
    'toggle', 'rem-done', 'mv-up', 'mv-down', 'del-task', 'edit-task',
    'del-plan', 'del-task-dlg', 'plan-create',
  ];
  const financeCategoryActions = ['li-new', 'li-edit', 'li-del'];
  const taskForms = ['quick-task', 'task', 'cal-add', 'dlg-task'];

  taskActions.forEach((action) => equal(actionNeedsProfileSetup(action), false));
  financeCategoryActions.forEach((action) => equal(actionNeedsProfileSetup(action), false));
  taskForms.forEach((form) => equal(PROFILE_ACCESS_FORMS.has(form), false));

  equal(actionNeedsProfileSetup('toggle-timer'), true);
  equal(PROFILE_ACCESS_FORMS.has('subject'), true);
});

const failures = results.filter((result) => !result.passed);
const summary = document.querySelector('#summary');
const list = document.querySelector('#results');

summary.textContent = `${results.length - failures.length}/${results.length} testes passaram.`;
summary.className = failures.length ? 'fail' : 'pass';

results.forEach((result) => {
  const item = document.createElement('li');
  item.className = result.passed ? 'pass' : 'fail';
  item.textContent = result.passed
    ? `OK — ${result.name}`
    : `FALHOU — ${result.name}: ${result.message}`;
  list.append(item);
});
