import assert from 'node:assert/strict';
import {
  applyCycleGoal,
  cycleGoalKind,
  hotFlashCount,
  normalizeCycleGoal,
  pendingPositiveTest,
  pillPackDay,
  pregnancyProgress,
  withHotFlash,
  withoutHotFlash,
} from '../src/js/features/cycle/goal.js';

assert.equal(normalizeCycleGoal(null), null);
assert.equal(cycleGoalKind(undefined), 'track');
assert.equal(cycleGoalKind({ kind: 'x' }), 'track');
assert.deepEqual(normalizeCycleGoal({ kind: 'pregnant', dueDate: '2027-05-01', junk: 1 }), {
  kind: 'pregnant',
  dueDate: '2027-05-01',
});

// Gravidez: 40 semanas contadas da data prevista.
const p = pregnancyProgress('2027-05-01', '2026-12-11');
assert.equal(p.daysLeft, 141);
assert.equal(p.week, 19);
assert.equal(p.day, 6);
assert.equal(p.trimester, 2);
assert.equal(pregnancyProgress('2028-05-01', '2026-12-11'), null);
assert.equal(pregnancyProgress('2026-01-01', '2026-12-11'), null);

// Cartela: 21 ativos e 7 de pausa, repetindo.
assert.deepEqual(
  [1, 21, 22, 28, 29].map((n) => {
    const day = pillPackDay({ start: '2026-12-01', active: 21, pause: 7 }, `2026-12-${String(n).padStart(2, '0')}`);
    return day.inPause ? `p${day.pauseDay}` : day.pill;
  }),
  [1, 21, 'p1', 'p7', 1],
);
assert.equal(pillPackDay({ start: '2026-12-01', active: 28, pause: 7 }, '2026-12-29').pill, 1);
assert.equal(pillPackDay({ start: 'x' }, '2026-12-11'), null);

// Ondas de calor: horários sem repetir, removíveis e contados por semana.
let goal = withHotFlash({ kind: 'perimenopause' }, '2026-12-11', '14:05');
goal = withHotFlash(goal, '2026-12-11', '09:30');
goal = withHotFlash(goal, '2026-12-11', '14:05');
goal = withHotFlash(goal, '2026-12-01', '08:00');
assert.deepEqual(goal.hotFlashes['2026-12-11'], ['09:30', '14:05']);
assert.equal(hotFlashCount(goal, '2026-12-11', 7), 2);
goal = withoutHotFlash(goal, '2026-12-11', '09:30');
assert.deepEqual(goal.hotFlashes['2026-12-11'], ['14:05']);
assert.equal(withHotFlash(goal, '2026-12-11', '25:00'), goal);

// Teste positivo recente oferece Gravidez uma vez.
const log = { '2026-12-09': { pregnancyTestResult: 'positive' }, '2026-12-10': { pregnancyTestResult: 'negative' } };
assert.equal(pendingPositiveTest({ kind: 'conceive' }, log, '2026-12-11'), '2026-12-09');
assert.equal(pendingPositiveTest({ kind: 'conceive', positiveSeen: '2026-12-09' }, log, '2026-12-11'), '');
assert.equal(pendingPositiveTest({ kind: 'pregnant' }, log, '2026-12-11'), '');

// Gravar no estado: onda de calor marca o sintoma do dia uma vez só.
const state = { settings: { prefs: {} }, cycleLog: { '2026-12-11': { mood: ['calm'] } } };
assert.deepEqual(applyCycleGoal(state, goal, { flashDay: '2026-12-11' }), ['settings', 'cycleLog']);
assert.deepEqual(state.cycleLog['2026-12-11'], { mood: ['calm'], pain: ['hotflash'] });
assert.deepEqual(applyCycleGoal(state, goal, { flashDay: '2026-12-11' }), ['settings']);
assert.equal(state.settings.prefs.cycleGoal.kind, 'perimenopause');
applyCycleGoal(state, null);
assert.equal(Object.hasOwn(state.settings.prefs, 'cycleGoal'), false);

console.log('cycle goal ok');

