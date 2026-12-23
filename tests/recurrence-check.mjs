// Quando a tarefa volta. 22 de dezembro de 2026 é uma terça.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  baseRepeatOf,
  nextDueByRule,
  nextRepeat,
  normalizeRepeatRule,
  repeatRuleLabel,
} from '../src/js/features/planning/recurrence.js';
import { collectTaskExtras, taskExtrasFor } from '../src/js/features/planning/task-extras.js';

const biweekly = { kind: 'weeks', every: 2, days: [3, 1, 1, 9] };

/** As próximas datas, resolvendo cada uma no próprio dia. */
function following(task, count) {
  const days = [];
  for (let current = task; days.length < count; days.push(current.dueDate))
    current = { ...current, ...nextRepeat(current, current.dueDate) };
  return days;
}

test('a cada duas semanas, na segunda e na quarta', () => {
  assert.deepEqual(normalizeRepeatRule(biweekly), { kind: 'weeks', every: 2, days: [1, 3] });
  assert.deepEqual(following({ dueDate: '2026-12-07', repeat: 'week', repeatRule: biweekly }, 4), [
    '2026-12-09',
    '2026-12-21',
    '2026-12-23',
    '2027-01-04',
  ]);
  assert.equal(repeatRuleLabel(biweekly), 'A cada 2 semanas, seg e qua');
});

test('dias depois de feita contam do dia em que foi feita', () => {
  assert.equal(nextDueByRule('2026-12-10', { kind: 'after', days: 3 }, '2026-12-13'), '2026-12-16');
  assert.equal(repeatRuleLabel({ kind: 'after', days: 1 }), '1 dia depois de feita');
});

test('todo dia 31 encolhe nos meses curtos e volta ao 31', () => {
  assert.deepEqual(following({ dueDate: '2027-01-31', repeat: 'month' }, 4), [
    '2027-02-28',
    '2027-03-31',
    '2027-04-30',
    '2027-05-31',
  ]);
});

test('atrasada, a próxima não nasce no passado', () => {
  assert.equal(nextRepeat({ dueDate: '2026-12-01', repeat: 'day' }, '2026-12-22').dueDate, '2026-12-22');
  assert.equal(nextRepeat({ dueDate: '2026-12-10', repeat: 'month' }, '2026-12-22').dueDate, '2027-01-10');
});

test('todo dia 30, adiada para o começo do mês seguinte, ainda volta neste mês', () => {
  const rule = { kind: 'months', every: 1, day: 30 };
  assert.equal(nextDueByRule('2027-01-02', rule), '2027-01-30');
  assert.equal(nextDueByRule('2027-01-30', rule), '2027-02-28');
});

test('regra que não existe não vale, e a coluna do banco guarda a mais parecida', () => {
  for (const rule of [null, [], { kind: 'hours', every: 2 }, { kind: 'weeks', every: 0 }, { kind: 'days', every: 400 }])
    assert.equal(normalizeRepeatRule(rule), null, JSON.stringify(rule));
  assert.deepEqual([biweekly, { kind: 'after', days: 3 }].map(baseRepeatOf), ['week', 'day']);
});

test('a regra guardada só volta se a repetição do banco ainda for a dela', () => {
  const { aula } = collectTaskExtras([{ id: 'aula', duration: 30, repeatRule: biweekly }, { id: 'outra' }]);
  assert.deepEqual(aula, { duration: 30, repeatRule: { kind: 'weeks', every: 2, days: [1, 3] } });
  assert.deepEqual(taskExtrasFor(aula, { repeat_rule: 'week' }), aula);
  assert.deepEqual(taskExtrasFor(aula, { repeat_rule: 'month' }), { duration: 30 });
});
