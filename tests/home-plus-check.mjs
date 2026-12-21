import assert from 'node:assert/strict';
import {
  dayPhase,
  daysUntilClosing,
  hourLabel,
  hoursRows,
  needsYouItems,
} from '../src/js/features/home/home-plus.js';
import { normalizeHomeLayout } from '../src/js/features/home/personalization.js';

const money = (cents) => `R$ ${(cents / 100).toFixed(2)}`;

// Fechamento do cartão: hoje, amanhã, virada de mês e dia 31 em mês curto.
assert.equal(daysUntilClosing(11, '2026-12-11'), 0);
assert.equal(daysUntilClosing(12, '2026-12-11'), 1);
assert.equal(daysUntilClosing(1, '2026-12-31'), 1);
assert.equal(daysUntilClosing(31, '2027-02-28'), 0);
assert.equal(daysUntilClosing(5, '2026-12-11'), 25);
assert.equal(daysUntilClosing(0, '2026-12-11'), null);

// Precisa de você hoje: do mais urgente ao menos urgente.
const needs = needsYouItems({
  todayKey: '2026-12-11',
  dues: [
    { key: 'a', date: '2026-12-11', label: 'Luz', cents: 12000 },
    { key: 'b', date: '2026-12-09', label: 'Internet', cents: 9990 },
  ],
  cards: [
    { id: 'c1', name: 'Nubank', closingDay: 12 },
    { id: 'c2', name: 'Inter', closingDay: 11 },
    { id: 'c3', name: 'Longe', closingDay: 20 },
  ],
  pill: { pill: 12, active: 21 },
  appointments: [
    { id: 'x', date: '2026-12-11', time: '15:30', title: 'Ginecologista' },
    { id: 'y', date: '2026-12-20', title: 'Outra' },
  ],
  overdueTasks: [{ id: 't1', title: 'Pagar boleto', dueDate: '2026-12-10' }],
  money,
});
assert.deepEqual(
  needs.map((item) => item.id),
  ['bills-overdue', 'bills-today', 'pill', 'appointment-x', 'closing-c2', 'tasks-overdue', 'closing-c1'],
);
assert.equal(needs[0].text, 'Internet venceu em 9 de dez');
assert.equal(needs[1].detail, 'R$ 120.00');
assert.equal(needs[3].text, 'Ginecologista às 15h30');
assert.equal(needs[4].text, 'Fatura do Inter fecha hoje');
assert.equal(needs[5].action, 'tasks-reschedule-overdue');
assert.equal(needs[5].text, 'Pagar boleto ficou atrasada');
const hidden = needsYouItems({
  todayKey: '2026-12-11',
  dues: [
    { key: 'a', date: '2026-12-11', label: 'Luz', cents: 100 },
    { key: 'b', date: '2026-12-11', label: 'Água', cents: 200 },
  ],
  hidden: true,
});
assert.equal(hidden[0].text, '2 contas vencem hoje');
assert.equal(hidden[0].detail, '••••');
assert.deepEqual(needsYouItems({ todayKey: '2026-12-11' }), []);

// Seu dia em horas em lista: tarefas e eventos com hora, em ordem, incluindo as concluídas.
// Linhas livres não entram na lista.
const rows = hoursRows([
  { kind: 'event', title: 'Café', start: 480, end: 540, source: {} },
  { kind: 'task', id: 't', title: 'Relatório', start: 600, end: 660, source: {} },
  { kind: 'event', title: 'Dentista', start: 900, end: 960, source: {} },
  { kind: 'task', id: 'd', title: 'Feita', start: 700, end: 730, done: true, source: {} },
]);
assert.deepEqual(
  rows.map((row) => [row.kind, row.start, row.done]),
  [
    ['event', 480, false],
    ['task', 600, false],
    ['task', 700, true],
    ['event', 900, false],
  ],
);
assert.equal(rows[2].id, 'd');
assert.equal(rows[0].id, '');
// Sem nada com hora no dia, a lista fica vazia.
assert.deepEqual(hoursRows([]), []);
assert.deepEqual(hoursRows([{ kind: 'free', start: 600, end: 1320 }]), []);
assert.equal(hourLabel('09:05'), '9h05');

// Arranjos salvos antes dos blocos novos mostram os blocos novos logo abaixo do sol.
const saved = normalizeHomeLayout({
  order: ['notices', 'areas', 'today', 'habits', 'summary', 'diary'],
  visible: ['notices', 'today', 'habits', 'diary'],
});
assert.deepEqual(saved.order.slice(0, 3), ['needs', 'timeline', 'log']);
assert.ok(['needs', 'timeline', 'log'].every((id) => saved.visible.includes(id)));
assert.equal(saved.visible.includes('areas'), false);

console.log('home-plus-check: ok');
