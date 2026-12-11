import assert from 'node:assert/strict';
import {
  dayPhase,
  dayPlanLine,
  daysUntilClosing,
  hourLabel,
  needsYouItems,
  timelineRows,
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

// Frase do dia pela hora.
assert.equal(dayPhase(8), 'morning');
assert.equal(dayPhase(14), 'afternoon');
assert.equal(dayPhase(21), 'evening');
assert.equal(dayPhase(3), 'evening');
const events = [{ title: 'Reunião', time: '09:00' }];
const tasks = [
  { title: 'Relatório', time: '11:00' },
  { title: 'Mercado' },
  { title: 'Ler', done: true },
];
const morning = dayPlanLine({ hour: 7, events, tasks, habits: { done: 0, total: 2 } });
assert.equal(
  morning.text,
  'Hoje tem 1 compromisso, 2 tarefas e 2 hábitos. O primeiro é às 9h: Reunião.',
);
assert.equal(morning.action.action, 'home-open-my-day');
const withFocus = dayPlanLine({ hour: 7, events, tasks, focus: ['Relatório', 'Mercado'] });
assert.match(withFocus.text, /As 3 do dia: Relatório e Mercado\.$/);
assert.equal(withFocus.action, undefined);
const afternoon = dayPlanLine({ hour: 14, now: '10:00', events, tasks, habits: { done: 2, total: 2 } });
assert.equal(afternoon.text, 'Próximo: Relatório, às 11h. Ainda faltam 2 tarefas.');
const evening = dayPlanLine({ hour: 21, events, tasks, habits: { done: 1, total: 2 } });
assert.equal(evening.text, 'Hoje você fez 1 tarefa e 1 hábito. 2 tarefas ficaram abertas.');
assert.equal(evening.action.action, 'tasks-move-open-tomorrow');
assert.equal(
  dayPlanLine({ hour: 21, tasks: [{ title: 'A', done: true }] }).text,
  'Hoje você fez 1 tarefa. Nada ficou aberto.',
);
assert.equal(dayPlanLine({ hour: 8 }).text, 'Seu dia está livre. Nada marcado para hoje.');

// Linha do tempo: tira o que já passou e as tarefas feitas, junta horários livres de 30 min ou mais.
const { rows, past } = timelineRows(
  [
    { kind: 'event', title: 'Café', start: 480, end: 540, source: {} },
    { kind: 'task', id: 't', title: 'Relatório', start: 600, end: 660, source: {} },
    { kind: 'event', title: 'Dentista', start: 900, end: 960, source: {} },
    { kind: 'task', id: 'd', title: 'Feita', start: 700, end: 730, done: true, source: {} },
  ],
  [
    { start: 660, end: 900 },
    { start: 960, end: 975 },
  ],
  620,
);
assert.equal(past, 2);
assert.deepEqual(
  rows.map((row) => [row.kind, row.start]),
  [
    ['task', 600],
    ['free', 660],
    ['event', 900],
  ],
);
assert.equal(rows[0].now, true);
assert.equal(rows[1].open, false);
// Sem nada com hora no dia, nenhum horário livre com prazo aparece.
assert.deepEqual(timelineRows([], [{ start: 600, end: 1320 }], 600).rows, []);
// Só tarefas já feitas: também nada de livre.
assert.deepEqual(
  timelineRows([{ kind: 'task', id: 'x', title: 'Feita', start: 540, end: 570, done: true }], [{ start: 600, end: 1320 }], 600)
    .rows,
  [],
);
// Depois do último compromisso, o livre vai até o fim do dia sem prazo.
const tail = timelineRows(
  [{ kind: 'event', title: 'Reunião', start: 660, end: 720 }],
  [
    { start: 600, end: 660 },
    { start: 720, end: 1320 },
  ],
  600,
).rows;
assert.deepEqual(
  tail.map((row) => [row.kind, row.start, Boolean(row.open)]),
  [
    ['free', 600, false],
    ['event', 660, false],
    ['free', 720, true],
  ],
);
assert.equal(hourLabel('09:05'), '9h05');

// Arranjos salvos antes dos blocos novos mostram os blocos novos logo abaixo do sol.
const saved = normalizeHomeLayout({
  order: ['notices', 'areas', 'today', 'habits', 'summary', 'diary'],
  visible: ['notices', 'today', 'habits', 'diary'],
});
assert.deepEqual(saved.order.slice(0, 4), ['quick', 'needs', 'timeline', 'log']);
assert.ok(['needs', 'timeline', 'log'].every((id) => saved.visible.includes(id)));
assert.equal(saved.visible.includes('areas'), false);

console.log('home-plus-check: ok');
assert.equal(dayPlanLine({ hour: 21, tasks: [{ title: 'A' }] }).text, '1 tarefa ficou aberta hoje.');
assert.equal(dayPlanLine({ hour: 21 }).text, 'Hoje foi um dia mais calmo.');
