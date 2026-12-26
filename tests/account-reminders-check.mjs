// A agenda de lembretes que sai da conta aberta. O texto e a hora são os que a pessoa vê no aviso.
import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleAccount } from '../src/js/app/sample-account.js';
import { accountReminders } from '../src/js/features/reminders/from-account.js';

const now = new Date(2026, 11, 22, 8);
const remindersOf = (reminders, change = () => {}, cycleConsent = true) => {
  const { account } = sampleAccount('2026-12-22');
  account.settings.prefs.reminders = { on: true, bills: false, tasks: false, hide: false, ...reminders };
  change(account);
  return accountReminders(account, { now, cycleConsent }).map(({ title, body, fire_at: at }) => {
    const date = new Date(at);
    return `${date.getDate()}/${date.getMonth() + 1} ${date.getHours()}h${date.getMinutes() || ''} ${title} | ${body}`;
  });
};
const plain = (list) => list.map((line) => line.replace(/\s/g, ' '));

test('conta avisa na véspera; a que já foi paga não avisa', () => {
  assert.deepEqual(plain(remindersOf({ bills: true })), [
    '24/12 9h Conta de luz vence amanhã | R$ 142,30',
    '4/1 9h Aluguel vence amanhã | R$ 1.450,00',
  ]);
  const paid = (account) => {
    account.finance.tx.find((tx) => tx.id === 'luz').paid = true;
  };
  assert.deepEqual(plain(remindersOf({ bills: true }, paid)), ['4/1 9h Aluguel vence amanhã | R$ 1.450,00']);
});

test('tarefa com hora avisa antes; feita ou de lista, não', () => {
  assert.deepEqual(remindersOf({ tasks: true }), ['22/12 17h50 Arrumar a casa às 18h | Daqui a 10 minutos']);
  const casa = (account) => account.tasks.find((task) => task.id === 'casa');
  for (const change of [(account) => (casa(account).done = true), (account) => (casa(account).list = 'Feira')])
    assert.deepEqual(remindersOf({ tasks: true }, change), []);
});

test('hábitos avisam só se faltar algum', () => {
  assert.equal(remindersOf({ habits: true })[0], '22/12 20h Seus hábitos de hoje | Faltam 2 para fechar o dia.');
});

test('desligado, ou área desligada, não avisa nada', () => {
  assert.deepEqual(remindersOf({ on: false, bills: true, tasks: true }), []);
  const without = (area) => (account) => {
    account.settings.areas[area] = false;
  };
  assert.deepEqual(remindersOf({ bills: true }, without('finances')), []);
  assert.deepEqual(remindersOf({ habits: true }, without('habits')), []);
});

test('Ciclo só avisa com a área ligada e a autorização em dia', () => {
  const withCycle = (account) => {
    account.cycle = ['2026-10-01', '2026-10-29', '2026-11-26'].map((start) => ({
      start,
      end: `${start.slice(0, 8)}${String(Number(start.slice(8)) + 2).padStart(2, '0')}`,
    }));
  };
  assert.deepEqual(remindersOf({ cycle: true }, withCycle), [
    '23/12 9h Menstruação prevista para amanhã | É uma estimativa e pode variar.',
  ]);
  assert.deepEqual(remindersOf({ cycle: true }, withCycle, false), []);
  const off = (account) => {
    withCycle(account);
    account.settings.areas.cycle = false;
  };
  assert.deepEqual(remindersOf({ cycle: true }, off), []);
});

test('resumo da manhã conta o que o dia pede, com o que atrasou, sem nomes', () => {
  const summary = remindersOf({ summary: true });
  assert.equal(summary[0], '23/12 8h Hoje: 1 conta, 3 tarefas e 3 hábitos | Toque para ver o seu dia.');
  assert.equal(summary.length, 6, 'o de hoje já passou das 8h');
  const empty = (account) => {
    account.tasks = [];
    account.habits = [];
    account.finance.tx = [];
  };
  assert.deepEqual(remindersOf({ summary: true }, empty), []);
});
