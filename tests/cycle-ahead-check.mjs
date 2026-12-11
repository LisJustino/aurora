import assert from 'node:assert/strict';
import { cycleStats } from '../src/js/features/cycle/calculations.js';
import {
  cycleAlerts,
  cyclePhaseOn,
  expectedAhead,
  phaseHabitIdeas,
  recurringSignals,
  signalWhen,
} from '../src/js/features/cycle/ahead.js';
import { SUGGESTED_HABITS } from '../src/js/features/habits/catalog.js';
import { MAX_QUESTIONS, normalizeCycleGoal, withoutQuestion, withQuestion } from '../src/js/features/cycle/goal.js';
import { buildCycleReport, cycleReportHtml } from '../src/js/features/cycle/report.js';
import { cycleReportPdf } from '../src/js/features/export/cycle-pdf.js';
import { cyclePhaseCalendar } from '../src/js/features/cycle/ahead.js';
import {
  dayStripLabel,
  renderWeekStrip,
  weekPhaseLine,
  weekStripDays,
} from '../src/js/features/planning/week-strip.js';

const label = (category, value) => `${category}-${value}`;
const periods = [
  { start: '2026-08-01', end: '2026-08-05' },
  { start: '2026-08-29', end: '2026-09-02' },
  { start: '2026-09-26', end: '2026-09-30' },
  { start: '2026-10-24', end: '2026-10-28' },
  { start: '2026-11-21', end: '2026-11-25' },
];
// Cólica nos dias 1 e 2 de cada ciclo; seios sensíveis 2 dias antes.
const log = {};
periods.forEach(({ start }, index) => {
  const d1 = start;
  const d2 = new Date(`${start}T12:00:00`);
  d2.setDate(d2.getDate() + 1);
  const d2k = d2.toISOString().slice(0, 10);
  log[d1] = { flow: 'medium', pain: ['cramp'] };
  log[d2k] = { flow: 'medium', pain: ['cramp'] };
  if (index > 0) {
    const b = new Date(`${start}T12:00:00`);
    b.setDate(b.getDate() - 2);
    log[b.toISOString().slice(0, 10)] = { pain: ['breast'] };
  }
});

// Ciclos de 28 dias: nenhum aviso.
const today = '2026-12-10';
const stats = cycleStats(log, periods, today);
assert.equal(stats.avg, 28);
assert.deepEqual(cycleAlerts({ cycleLog: log, stats, asOfDate: today }), []);

// Sinais que se repetem.
const signals = recurringSignals({
  cycleLog: log,
  stats,
  asOfDate: today,
  getLabel: label,
});
const cramp = signals.find((item) => item.key === 'pain:cramp');
assert.equal(cramp.anchor, 'early');
assert.deepEqual(cramp.offsets, [1, 2]);
assert.equal(signalWhen(cramp), 'nos dias 1 e 2 do ciclo');
const breast = signals.find((item) => item.key === 'pain:breast');
assert.equal(breast.anchor, 'before');
assert.equal(signalWhen(breast), '2 dias antes da menstruação');

// Próxima menstruação estimada em 19/12: em 13/12 a semana pega seios (17/12) e cólica (19 e 20/12).
const ahead = expectedAhead({
  cycleLog: log,
  stats,
  asOfDate: '2026-12-13',
  getLabel: label,
});
assert.deepEqual(
  ahead.map((item) => item.key),
  ['pain:cramp', 'pain:breast'],
);
assert.deepEqual(ahead[0].days, ['2026-12-19']);
assert.equal(ahead[0].sentence, 'pain-cramp costuma vir nos dias 1 e 2 do ciclo');
assert.deepEqual(ahead[1].days, ['2026-12-17']);
// Longe da próxima menstruação, nada aparece.
assert.deepEqual(expectedAhead({ cycleLog: log, stats, asOfDate: today, getLabel: label }), []);

// Atraso fora da variação e ciclo acima de 38 dias pede consulta.
const late = cycleAlerts({ cycleLog: log, stats, asOfDate: '2027-01-05' });
assert.equal(late[0].key, 'late');
assert.equal(late[0].tone, 'doctor');
assert.match(late[0].doctor, /dia 46 do ciclo/);
// Com pílula, atraso e duração não entram.
assert.deepEqual(cycleAlerts({ cycleLog: log, stats, asOfDate: '2027-01-05', onPill: true }), []);
// Na gravidez, nenhum aviso.
assert.deepEqual(
  cycleAlerts({
    cycleLog: log,
    stats,
    asOfDate: '2027-01-05',
    goalKind: 'pregnant',
  }),
  [],
);

// Menstruação de 10 dias.
const longPeriods = [...periods.slice(0, 4), { start: '2026-11-21', end: '2026-11-30' }];
const longStats = cycleStats({}, longPeriods, today);
const longAlerts = cycleAlerts({
  cycleLog: {},
  stats: longStats,
  asOfDate: today,
});
assert.equal(longAlerts[0].key, 'long-period');
assert.match(longAlerts[0].title, /10 dias/);

// Último ciclo de 45 dias: fora da referência.
const longCycle = [...periods.slice(0, 4), { start: '2026-12-08', end: '2026-12-11' }];
const longCycleAlerts = cycleAlerts({
  cycleLog: {},
  stats: cycleStats({}, longCycle, '2026-12-15'),
  asOfDate: '2026-12-15',
});
assert.equal(longCycleAlerts[0].key, 'cycle-range');
assert.match(longCycleAlerts[0].title, /45 dias/);

// Ciclo de 36 dias quando o normal é 28: fora do próprio padrão.
const ownGap = [...periods.slice(0, 4), { start: '2026-11-29', end: '2026-12-02' }];
const ownAlerts = cycleAlerts({
  cycleLog: {},
  stats: cycleStats({}, ownGap, '2026-12-05'),
  asOfDate: '2026-12-05',
});
assert.equal(ownAlerts[0].key, 'own-pattern');
assert.match(ownAlerts[0].text, /8 dias a mais que o seu normal \(28 dias\)/);

// Escape fora da menstruação em 2 dias.
const spotLog = {
  ...log,
  '2026-12-01': { flow: 'spot' },
  '2026-12-04': { flow: 'spot' },
};
const spot = cycleAlerts({
  cycleLog: spotLog,
  stats: cycleStats(spotLog, periods, today),
  asOfDate: today,
});
assert.equal(spot[0].key, 'spotting');

// Fase de cada dia.
assert.equal(cyclePhaseOn('2026-11-22', stats).key, 'menstruation');
assert.equal(cyclePhaseOn('2026-11-28', stats).key, 'follicular');
assert.equal(cyclePhaseOn('2026-12-04', stats).key, 'ovulation');
assert.equal(cyclePhaseOn('2026-12-10', stats).key, 'luteal');
assert.equal(cyclePhaseOn('2026-12-19', stats, new Set(['2026-12-19'])).label, 'Menstruação prevista');
assert.equal(cyclePhaseOn('2026-12-25', stats).key, 'follicular');
assert.equal(cyclePhaseOn('2027-06-01', stats), null);

// Ideias de hábitos por fase vêm do catálogo.
const luteal = phaseHabitIdeas('luteal', SUGGESTED_HABITS);
assert.equal(luteal.ideas.length, 3);
assert.ok(luteal.ideas.every((idea) => SUGGESTED_HABITS.includes(idea)));
for (const key of ['menstruation', 'follicular', 'fertile', 'ovulation', 'luteal']) {
  assert.ok(phaseHabitIdeas(key, SUGGESTED_HABITS, 9).ideas.length >= 3, key);
}

// Perguntas para a consulta: limpas, com limite, e no começo do resumo e do PDF.
let goal = withQuestion({ kind: 'track' }, '  Essa cólica forte é normal?  ', 'q1');
goal = withQuestion(goal, '', 'q2');
goal = withQuestion(goal, 'x'.repeat(300), 'q3');
assert.deepEqual(
  goal.questions.map((item) => item.id),
  ['q1', 'q3'],
);
assert.equal(goal.questions[0].text, 'Essa cólica forte é normal?');
assert.equal(goal.questions[1].text.length, 200);
assert.deepEqual(
  withoutQuestion(goal, 'q3').questions.map((item) => item.id),
  ['q1'],
);
assert.equal(normalizeCycleGoal({ kind: 'track', questions: [{ id: 'a', text: '  ' }] }).questions, undefined);
const many = Array.from({ length: MAX_QUESTIONS + 5 }, (_, i) => ({ id: `q${i}`, text: `Pergunta ${i}` }));
assert.equal(normalizeCycleGoal({ kind: 'track', questions: many }).questions.length, MAX_QUESTIONS);

const reportGoal = {
  ...goal,
  appointments: [
    { id: 'old', date: '2026-11-01', title: 'Ginecologista' },
    { id: 'next', date: '2026-12-20', time: '09:30', title: 'Ginecologista' },
  ],
  pill: { start: '2026-11-01', active: 21, pause: 7 },
};
const lateStats = cycleStats(log, periods, '2027-01-05');
const report = buildCycleReport({
  cycleLog: log,
  stats: lateStats,
  asOfDate: '2027-01-05',
  getLabel: label,
  goal: { ...reportGoal, pill: undefined },
});
assert.deepEqual(report.questions, ['Essa cólica forte é normal?', 'x'.repeat(200)]);
assert.deepEqual(report.appointments, []);
assert.equal(report.pill, null);
assert.equal(report.alerts[0].title.length > 0, true);
const soon = buildCycleReport({
  cycleLog: log,
  stats: cycleStats(log, periods, '2026-12-10'),
  asOfDate: '2026-12-10',
  getLabel: label,
  goal: reportGoal,
  includeMedication: true,
});
assert.deepEqual(
  soon.appointments.map((item) => item.id),
  ['next'],
);
assert.deepEqual(soon.pill, { start: '2026-11-01', active: 21, pause: 7 });
assert.deepEqual(soon.alerts, []);
const fmt = {
  esc: (text) => String(text).replace(/</g, '&lt;'),
  longDate: (day) => day,
  shortDate: (day) => day,
  plural: (n, one, many) => (n === 1 ? one : many),
};
const html = cycleReportHtml(soon, fmt);
assert.ok(html.indexOf('Perguntas para a consulta') < html.indexOf('Ciclos recentes'));
assert.ok(html.includes('<li>Ginecologista: 2026-12-20 às 09:30</li>'));
assert.ok(html.includes('Cartela de 21 comprimidos com 7 dias de pausa.'));
assert.ok(cycleReportHtml(report, fmt).includes('Avisos pelos registros'));
const pdf = cycleReportPdf(soon, fmt);
assert.ok(pdf instanceof Uint8Array && pdf.length > 1000);

// Fase do ciclo nos dias da semana do Planejar.
const calendar = cyclePhaseCalendar({ cycleLog: log, cycle: periods, asOfDate: '2026-12-16' });
assert.equal(cyclePhaseCalendar({ cycleLog: log, cycle: periods, asOfDate: '2026-12-16', onPill: true }), null);
assert.equal(cyclePhaseCalendar({ cycleLog: log, cycle: periods, asOfDate: '2026-12-16', goalKind: 'pregnant' }), null);
assert.equal(cyclePhaseCalendar({ cycleLog: {}, cycle: [], asOfDate: '2026-12-16' }), null);
const week = weekStripDays({ anchor: '2026-12-16', today: '2026-12-16', weekStart: 1, phaseOf: calendar.phaseOf });
assert.equal(week[0].day, '2026-12-14');
assert.equal(week[0].phase.key, 'luteal');
assert.equal(week[5].phase.key, 'menstruation');
assert.equal(week[5].phase.label, 'Menstruação prevista');
assert.deepEqual(
  weekPhaseLine(week).map((part) => part.text),
  ['Fase lútea 14 a 18', 'Menstruação prevista 19 a 20'],
);
assert.match(dayStripLabel(week[5]), /Ciclo: Menstruação prevista$/);
assert.ok(renderWeekStrip(week, '2026-12-16').s.includes('plan-week-phases'));
const plainWeek = weekStripDays({ anchor: '2026-12-16', today: '2026-12-16', weekStart: 1 });
assert.ok(plainWeek.every((item) => item.phase === null));
assert.ok(!renderWeekStrip(plainWeek).s.includes('plan-week-phase'));

console.log('cycle-ahead-check: ok');
