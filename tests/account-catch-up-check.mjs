// O que a conta faz sozinha entre uma visita e outra. As datas foram conferidas no calendário de 2027.
import assert from 'node:assert/strict';
import test from 'node:test';
import { catchUp } from '../src/js/features/account/catch-up.js';

const today = '2027-01-02';
const now = new Date(2027, 0, 2, 9);
const rent = {
  id: 'aluguel',
  type: 'out',
  accountId: 'conta',
  category: 'Moradia',
  desc: 'Aluguel',
  cents: 145000,
  day: 31,
  startYM: '2026-11',
  lastYM: '2026-12',
};
const accountWith = ({ recurring = [], tx = [], habits = [], habitPause = null }) => ({
  settings: { prefs: { habitPause } },
  tasks: [],
  habits,
  finance: {
    accounts: [
      { id: 'conta', type: 'checking' },
      { id: 'cartao', type: 'credit' },
    ],
    tx,
    recurring,
  },
});
const run = (parts) => {
  const account = accountWith(structuredClone(parts));
  return { changed: catchUp(account, { today, now }), account };
};
const datesOf = ({ account }) => account.finance.tx.map((tx) => tx.date);

test('conta fixa do dia 31 fica lançada até três meses à frente, no último dia de cada mês', () => {
  const result = run({ recurring: [rent] });
  assert.equal(result.changed, true);
  assert.deepEqual(datesOf(result), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  const [first] = result.account.finance.tx;
  assert.deepEqual([first.desc, first.cents, first.paid, first.recId], ['Aluguel', 145000, false, 'aluguel']);
  assert.equal(result.account.finance.recurring[0].lastYM, '2027-04');
  assert.equal(catchUp(result.account, { today, now }), false);
});

test('pausada, encerrada ou de uma conta que não existe mais não lança nada', () => {
  assert.deepEqual(datesOf(run({ recurring: [{ ...rent, endYM: '2027-02' }] })), ['2027-01-31', '2027-02-28']);
  for (const change of [{ paused: true }, { endYM: '2026-12' }, { accountId: 'apagada' }])
    assert.equal(run({ recurring: [{ ...rent, ...change }] }).changed, false);
});

test('no cartão já entra na fatura; a primeira que nasceu paga conta como paga naquele dia', () => {
  const started = { ...rent, startYM: '2027-04', lastYM: null, day: 5 };
  const [onCard] = run({ recurring: [{ ...started, accountId: 'cartao' }] }).account.finance.tx;
  assert.deepEqual([onCard.paid, 'settledDate' in onCard], [true, false]);
  const [paid] = run({ recurring: [{ ...started, firstPaid: true }] }).account.finance.tx;
  assert.deepEqual([paid.paid, paid.settledDate], [true, '2027-04-05']);
});

test('mês lançado por dois aparelhos fica um só, e é o pago', () => {
  const twice = [
    { id: 'a', recId: 'aluguel', date: '2026-12-31', paid: false },
    { id: 'b', recId: 'aluguel', date: '2026-12-31', paid: true },
    { id: 'c', date: '2026-12-31', paid: false },
  ];
  const { changed, account } = run({ tx: twice });
  assert.equal(changed, true);
  assert.deepEqual(
    account.finance.tx.map(({ id }) => id),
    ['b', 'c'],
  );
});

test('hábito volta da pausa no dia seguinte ao combinado', () => {
  const habit = { id: 'ler', name: 'Ler', days: [0, 1, 2, 3, 4, 5, 6], completions: [], status: 'paused' };
  const statusWith = (parts) => {
    const { account } = run({ habits: [{ ...habit, ...parts.habit }], habitPause: parts.habitPause });
    return account.habits[0].status;
  };
  assert.equal(statusWith({ habitPause: { until: '2027-01-01', reason: 'Viagem' } }), 'active');
  assert.equal(statusWith({ habitPause: { until: '2027-01-02', reason: 'Viagem' } }), 'paused');
  assert.equal(statusWith({ habit: { pausedUntil: '2027-01-01' } }), 'active');
  assert.equal(statusWith({ habit: { pausedUntil: '2027-01-02' } }), 'paused');
});
