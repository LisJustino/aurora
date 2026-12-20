import assert from 'node:assert/strict';
import {
  HABIT_GRID_WEEK_MAX,
  HABIT_GRID_WEEK_MIN,
  HABIT_STACK_ANCHORS,
  habitCountStep,
  habitGridWeekDays,
  habitIsRestDay,
  habitIsSkipped,
  habitReminderLabel,
  habitStackSuggestion,
  habitStats,
  habitWeekQuantity,
  isValidHabit,
} from '../src/js/features/habits/model.js';
import { isHabitProofPhoto } from '../src/js/features/habits/proof-image.js';

const all = [0, 1, 2, 3, 4, 5, 6];
const mk = (name, extra = {}) => ({ id: name, name, days: all, completions: [], status: 'active', ...extra });

// Semana mostrada: segunda a domingo, com os limites −3 a +1.
let days = habitGridWeekDays('2026-12-15', 1, 0);
assert.deepEqual(days, ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
assert.equal(habitGridWeekDays('2026-12-15', 1, -3)[0], '2026-11-23');
assert.equal(habitGridWeekDays('2026-12-15', 1, 1)[0], '2026-12-21');
assert.equal(habitGridWeekDays('2026-12-15', 1, -9)[0], habitGridWeekDays('2026-12-15', 1, -3)[0]);
assert.equal(habitGridWeekDays('2026-12-15', 1, 5)[0], habitGridWeekDays('2026-12-15', 1, 1)[0]);
assert.equal(HABIT_GRID_WEEK_MIN, -3);
assert.equal(HABIT_GRID_WEEK_MAX, 1);
// Semana começando no domingo.
assert.deepEqual(habitGridWeekDays('2026-12-15', 0, 0).slice(0, 2), ['2026-12-13', '2026-12-14']);

// Descanso programado: lua no círculo, sem falta e sem quebrar a sequência.
// Segunda e terça feitas, quarta em descanso, quinta perdida, sexta feita.
const walk = mk('Caminhada', {
  days: [1, 2, 3, 4, 5],
  restDays: [3],
  completions: ['2026-12-14', '2026-12-15', '2026-12-18'],
});
assert.equal(habitIsRestDay(walk, '2026-12-16'), true);
assert.equal(habitIsRestDay(walk, '2026-12-17'), false);
assert.equal(habitIsSkipped(walk, '2026-12-16', '2026-12-18'), true);
assert.equal(habitIsSkipped(walk, '2026-12-17', '2026-12-18'), false);
assert.equal(habitStats(walk, '2026-12-18', 1).streak, 3);
// Sem o descanso, quarta e quinta perdidas na mesma semana quebrariam a sequência em 1.
const walkNoRest = mk('Caminhada', {
  days: [1, 2, 3, 4, 5],
  completions: ['2026-12-14', '2026-12-15', '2026-12-18'],
});
assert.equal(habitStats(walkNoRest, '2026-12-18', 1).streak, 1);

// Lembrete na linha.
assert.equal(habitReminderLabel(mk('A', { reminders: [{ time: '07:30' }] })), '7h30');
assert.equal(
  habitReminderLabel(
    mk('A', { reminders: [{ time: '08:00' }, { time: '14:00' }, { time: '20:00', smart: true }] }),
  ),
  '8h 14h 20h · esperto 20h',
);
assert.equal(habitReminderLabel(mk('A', {})), '');

// Passo da quantidade: 5 min quando a unidade é minuto, 1 nas demais.
assert.equal(habitCountStep(mk('Ler', { kind: 'count', unit: 'min' })), 5);
assert.equal(habitCountStep(mk('Água', { kind: 'count', unit: 'copos' })), 1);

// Total da semana em quantidade.
const read = mk('Ler', {
  kind: 'count',
  target: 10,
  unit: 'min',
  amounts: { '2026-12-14': 10, '2026-12-15': 4 },
});
assert.equal(habitWeekQuantity(read, ['2026-12-14', '2026-12-15', '2026-12-16']), 14);
assert.equal(habitWeekQuantity(mk('A', { kind: 'do' }), ['2026-12-14']), 0);

// Âncoras de empilhar.
assert.deepEqual(
  HABIT_STACK_ANCHORS.map(([id]) => id),
  ['acordar', 'escovar-os-dentes', 'cafe-da-manha', 'sentar-para-almocar', 'chegar-em-casa', 'deitar'],
);

// Validação dos campos novos.
const photo = `data:image/jpeg;base64,/9j/${'A'.repeat(12)}`;
assert.equal(isHabitProofPhoto(photo), true);
assert.equal(isHabitProofPhoto('data:image/png;base64,/9j/AAAAAAAAAAAAAAAA'), false);
const base = mk('Ler', {
  kind: 'count',
  target: 10,
  unit: 'min',
  reminders: [{ time: '22:00', smart: true }],
  stackAfter: 'acordar',
  restDays: [0],
  proofs: [],
});
assert.equal(isValidHabit(base), true);
assert.equal(isValidHabit({ ...base, reminders: [{ time: '25:00' }] }), false);
assert.equal(isValidHabit({ ...base, reminders: [{ time: '22:00', smart: 'sim' }] }), false);
assert.equal(isValidHabit({ ...base, stackAfter: 'x'.repeat(61) }), false);
assert.equal(isValidHabit({ ...base, restDays: [7] }), false);
assert.equal(isValidHabit({ ...base, restDays: [0, 0] }), false);
assert.equal(
  isValidHabit({ ...base, proofs: [{ day: '2026-12-14', photo: 'data:image/png;base64,xxx' }] }),
  false,
);
assert.equal(
  isValidHabit({ ...base, proofs: [{ day: '2026-12-14', photo }, { day: '2026-12-14', photo }] }),
  false,
);
assert.equal(isValidHabit({ ...base, proofs: [{ day: '2026-12-14', photo }] }), true);

// Empilhar hábitos: a sugestão aparece quando o anterior foi feito hoje.
const stackHabits = [
  mk('Caminhada', { days: [1, 2, 3, 4, 5], completions: ['2026-12-15'] }),
  mk('Alongar', { days: [1, 2, 3, 4, 5], stackAfter: 'Caminhada' }),
  mk('Ler', { days: [1, 2, 3, 4, 5], stackAfter: 'acordar' }),
];
const done = (habit, day) => habit.completions.includes(day);
const neverSkip = () => false;
let stack = habitStackSuggestion(stackHabits, '2026-12-15', done, neverSkip);
assert.equal(stack?.after.name, 'Caminhada');
assert.equal(stack?.next.name, 'Alongar');
// Âncora não é hábito: "Ler" (depois de acordar) não gera sugestão sozinho.
assert.equal(habitStackSuggestion([stackHabits[2]], '2026-12-15', done, neverSkip), null);
// Sem o anterior feito, não há sugestão.
assert.equal(
  habitStackSuggestion(
    [mk('Caminhada', { days: [1, 2, 3, 4, 5] }), mk('Alongar', { days: [1, 2, 3, 4, 5], stackAfter: 'Caminhada' })],
    '2026-12-15',
    done,
    neverSkip,
  ),
  null,
);
// O próximo já feito hoje também não gera sugestão.
assert.equal(
  habitStackSuggestion(
    [
      mk('Caminhada', { days: [1, 2, 3, 4, 5], completions: ['2026-12-15'] }),
      mk('Alongar', { days: [1, 2, 3, 4, 5], stackAfter: 'Caminhada', completions: ['2026-12-15'] }),
    ],
    '2026-12-15',
    done,
    neverSkip,
  ),
  null,
);

console.log('habit-grid-check: ok');
