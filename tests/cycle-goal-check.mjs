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

// Cada objetivo mostra o seu cartão na tela do Ciclo.
const { renderCycleView } = await import('../src/js/features/cycle/view.js');
const { cycleStats, cycleDayNumber, topSymptoms } = await import('../src/js/features/cycle/calculations.js');
const { h } = await import('../src/js/utils/dom.js');
const { addDays, today } = await import('../src/js/utils/dates.js');
const day0 = today();
const renderGoal = (cycleGoal, cycleLog = {}) =>
  renderCycleView({
    S: {
      cycle: [
        { start: addDays(day0, -38), end: addDays(day0, -34) },
        { start: addDays(day0, -10), end: addDays(day0, -6) },
      ],
      cycleLog,
      settings: { prefs: { cycleGoal } },
    },
    ui: { cycDay: '', calMonth: day0.slice(0, 7), openDetails: {} },
    gate: () => null,
    areaPageTitle: () => h`<header>Ciclo</header>`,
    cycleStats,
    dayLog: (day) => cycleLog[day] || {},
    cycleDayNumber,
    hasAnyLog: (entry) => Boolean(entry && Object.keys(entry).length),
    cyclePeriodEnd: (period) => period.end || period.start,
    cycleCalendarPhase: () => '',
    topSymptoms,
    cycLabel: (_category, value) => value,
    weekStartDay: () => 1,
    clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
    plural: (count, one, many) => (count === 1 ? one : many),
    cycleLogSummary: () => '',
    CYC_ICON: { flow: 'droplet' },
    cap: (value) => value,
    ymLabel: (value) => value,
  }).s;

const track = renderGoal(undefined);
assert.match(track, /Seu objetivo/);
assert.match(track, /Cartela da pílula/);
const pregnant = renderGoal({ kind: 'pregnant', dueDate: addDays(day0, 141) });
assert.match(pregnant, /19 semanas e 6 dias/);
assert.doesNotMatch(pregnant, /Próximas previsões/);
assert.match(renderGoal({ kind: 'conceive' }), /Teste de ovulação/);
const meno = renderGoal({ kind: 'perimenopause', hotFlashes: { [day0]: ['09:30'] } });
assert.match(meno, /Ondas de calor/);
assert.match(meno, /09:30/);
assert.match(meno, /Sono da noite/);
assert.match(
  renderGoal({ kind: 'track' }, { [addDays(day0, -1)]: { pregnancyTestResult: 'positive' } }),
  /Acompanhar gravidez/,
);
assert.match(
  renderGoal({ kind: 'track', pill: { start: addDays(day0, -3), active: 21, pause: 7 } }),
  /Comprimido 4 de 21/,
);

console.log('cycle goal view ok');
