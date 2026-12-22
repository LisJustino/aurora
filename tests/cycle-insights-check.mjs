import assert from 'node:assert/strict';
import {
  averagePeriodLength,
  cycleHistory,
  cycleRegularitySummary,
  cycleStats,
  daysWithSymptom,
  nextPeriodRange,
  periodDelay,
  predictedPeriodDaySet,
  symptomPhasePatterns,
  nextFertileWindow,
  upcomingCycleForecasts,
} from '../src/js/features/cycle/calculations.js';
import {
  cyclePhaseDetails,
  cycleWheelSegments,
  estimatedCyclePhase,
  periodDayNumber,
} from '../src/js/features/cycle/phases.js';
import { buildCycleReport, cycleReportHtml } from '../src/js/features/cycle/report.js';

const flow = (days) => Object.fromEntries(days.map((day) => [day, { flow: 'medium' }]));
const periods = [
  { start: '2026-08-01', end: '2026-08-05' },
  { start: '2026-08-29', end: '2026-09-02' },
  { start: '2026-09-28', end: '2026-10-01' },
  { start: '2026-10-27', end: '2026-10-30' },
];
const today = '2026-11-21';
const stats = cycleStats({}, periods, today);
assert.deepEqual(stats.starts, ['2026-08-01', '2026-08-29', '2026-09-28', '2026-10-27']);
assert.equal(stats.min, 28);
assert.equal(stats.max, 30);

// histórico: mais recente primeiro
const history = cycleHistory(stats.starts, stats.set);
assert.equal(history.length, 4);
assert.deepEqual(history[0], { start: '2026-10-27', periodLength: 4, length: null, ongoing: true });
assert.deepEqual(history[1], { start: '2026-09-28', periodLength: 4, length: 29, ongoing: false });
assert.equal(history[3].length, 28);
assert.equal(cycleHistory(stats.starts, stats.set, 2).length, 2);
assert.deepEqual(cycleHistory(null, null), []);

// previsão em faixa
const range = nextPeriodRange(stats);
assert.deepEqual(range, { from: '2026-11-24', to: '2026-11-26', single: false });
assert.equal(nextPeriodRange(cycleStats({}, [periods[0]], today)), null);

// atraso
assert.equal(periodDelay(stats, '2026-11-20'), null);
assert.deepEqual(periodDelay(stats, '2026-11-27'), { days: 2, insideRange: false });
assert.deepEqual(periodDelay(stats, '2026-11-26'), { days: 1, insideRange: true });
assert.equal(periodDelay(stats, '2027-03-01'), null);

// padrões por fase: cólica mais frequente durante o período
const log = {
  ...flow(['2026-09-28', '2026-09-29']),
  '2026-09-28': { flow: 'medium', pain: ['cramp'] },
  '2026-09-29': { flow: 'medium', pain: ['cramp'] },
  '2026-10-24': { pain: ['cramp'] },
  '2026-10-27': { flow: 'heavy', pain: ['cramp'] },
  '2026-10-12': { mood: ['happy'] },
  '2026-10-13': { mood: ['happy'] },
  '2026-10-14': { mood: ['happy'] },
  '2026-11-10': { mood: ['happy'] },
};
const logStats = cycleStats(log, periods, today);
const label = (category, value) => `${category}/${value}`;
const patterns = symptomPhasePatterns(log, logStats, today, label);
assert.deepEqual(patterns.map((item) => item.value), ['cramp']);
assert.equal(patterns[0].bucket, 'period');
assert.equal(patterns[0].count, 4);
assert.equal(patterns[0].percent, 75);
assert.equal(patterns[0].label, 'pain/cramp');
assert.deepEqual(symptomPhasePatterns({}, logStats, today, label), []);

// resumo para consulta: só ciclo e sintomas, com texto escapado
const sensitiveLog = { ...log, '2026-11-01': { sexualActivity: true, note: 'texto privado', ovulationTestResult: 'positive', pain: ['<b>x</b>'] } };
const report = buildCycleReport({ cycleLog: sensitiveLog, stats: cycleStats(sensitiveLog, periods, today), asOfDate: today, getLabel: label });
assert.equal(report.cycles.length, 3);
assert.equal(report.avgPeriod, 5);
assert.equal(report.lastStart, '2026-10-27');
const html = cycleReportHtml(report, {
  esc: (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]),
  longDate: (day) => `longo ${day}`,
  shortDate: (day) => `curto ${day}`,
  plural: (n, one, many) => (n === 1 ? one : many),
});
assert.ok(html.includes('Resumo do ciclo'));
assert.ok(html.includes('curto 2026-09-28'));
assert.ok(!html.includes('texto privado'));
assert.ok(!html.includes('sexual'));
assert.ok(!html.includes('<b>x</b>'));
assert.ok(html.includes('&lt;b&gt;x&lt;/b&gt;'));

// filtro de dias por sintoma (últimos 180 dias, mais recente primeiro)
assert.deepEqual(daysWithSymptom(log, 'pain:cramp', today, 180), ['2026-10-27', '2026-10-24', '2026-09-29', '2026-09-28']);
assert.deepEqual(daysWithSymptom(log, 'mood:happy', today, 180), ['2026-11-10', '2026-10-14', '2026-10-13', '2026-10-12']);
assert.deepEqual(daysWithSymptom(log, 'invalido', today, 180), []);

// opções explícitas do resumo para consulta: medicação e anotações entram apenas quando ativadas; intimidade nunca entra
const medLog = {
  ...sensitiveLog,
  '2026-11-18': { medicationTaken: true, note: 'Nota com <script>' },
  '2026-11-19': { medicationTaken: false },
};
const customReport = buildCycleReport({
  cycleLog: medLog,
  stats: cycleStats(medLog, periods, today),
  asOfDate: today,
  getLabel: label,
  includeMedication: true,
  includeNotes: true,
});
assert.deepEqual(customReport.medication, { taken: 1, missed: 1 });
assert.equal(customReport.notes.length, 2);
const customHtml = cycleReportHtml(customReport, {
  esc: (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]),
  longDate: (day) => `longo ${day}`,
  shortDate: (day) => `curto ${day}`,
  plural: (n, one, many) => (n === 1 ? one : many),
});
assert.ok(customHtml.includes('Medicação (últimos 90 dias)'));
assert.ok(customHtml.includes('1 dia tomado'));
assert.ok(customHtml.includes('1 dia não tomado'));
assert.ok(customHtml.includes('Anotações registradas (últimos 90 dias)'));
assert.ok(customHtml.includes('texto privado'));
assert.ok(customHtml.includes('Nota com &lt;script&gt;'));
assert.ok(!customHtml.includes('<script>'));
assert.ok(!customHtml.includes('sexual'));

// duração média do período e análise de regularidade (Clue/Flo)
const avgPeriod = averagePeriodLength(stats.starts, stats.set);
assert.deepEqual(avgPeriod, { avg: 5, count: 4 });
const regularity = cycleRegularitySummary(stats, avgPeriod);
assert.equal(regularity.cycleLength.value, 29);
assert.equal(regularity.cycleLength.inTypicalRange, true);
assert.equal(regularity.variation.regular, true);
assert.equal(regularity.periodLength.value, 5);
assert.equal(regularity.periodLength.inTypicalRange, true);

// previsões dos próximos 3 ciclos e conjunto de dias previstos
const forecasts = upcomingCycleForecasts(stats, avgPeriod.avg, today, 3);
assert.equal(forecasts.length, 3);
assert.equal(forecasts[0].start, '2026-11-25');
assert.equal(forecasts[0].end, '2026-11-29');
assert.equal(forecasts[1].start, '2026-12-24');
assert.equal(forecasts[2].start, '2027-01-22');
const predictedDays = predictedPeriodDaySet(forecasts);
assert.equal(predictedDays.size, 15);
assert.ok(predictedDays.has('2026-11-25'));
assert.ok(predictedDays.has('2026-11-29'));
assert.ok(predictedDays.has('2026-12-26'));
assert.deepEqual(upcomingCycleForecasts(stats, avgPeriod.avg, '2026-11-30', 3), []);

// janela fértil: a do ciclo em andamento até o último dia dela, depois a do próximo
const lunar = { avg: 28, next: '2027-01-18', starts: ['2026-11-23', '2026-12-21'], canEstimateFertility: true };
assert.deepEqual(nextFertileWindow(lunar, '2026-12-22'), { start: '2026-12-29', end: '2027-01-03' });
assert.deepEqual(nextFertileWindow(lunar, '2027-01-03'), { start: '2026-12-29', end: '2027-01-03' });
assert.deepEqual(nextFertileWindow(lunar, '2027-01-04'), { start: '2027-01-26', end: '2027-01-31' });
assert.equal(nextFertileWindow(lunar, '2027-01-19'), null);
assert.equal(nextFertileWindow({ ...lunar, canEstimateFertility: false }, '2026-12-22'), null);

// previsão de fases até 3 ciclos futuros + roda proporcional de fases
assert.equal(estimatedCyclePhase('2027-01-07', stats.starts, stats.avg, stats.set, true), 'ovulation');
assert.equal(estimatedCyclePhase('2027-01-04', stats.starts, stats.avg, stats.set, true), 'fertile');
assert.equal(periodDayNumber('2026-10-29', stats.set), 3);
assert.equal(periodDayNumber('2026-11-05', stats.set), null);
const regularWheel = cycleWheelSegments(28, 5, true);
assert.deepEqual(
  regularWheel.map((seg) => seg.key),
  ['period', 'follicular', 'fertile', 'luteal'],
);
assert.equal(
  regularWheel.reduce((sum, seg) => sum + seg.days, 0),
  28,
);
const irregularWheel = cycleWheelSegments(28, 5, false);
assert.deepEqual(
  irregularWheel.map((seg) => seg.key),
  ['period', 'tracking'],
);
const lutealDetails = cyclePhaseDetails({ day: '2026-11-21', cycleDay: 26, stats });
assert.equal(lutealDetails.key, 'luteal');
const menstrualDetails = cyclePhaseDetails({ day: '2026-10-29', cycleDay: 3, stats });
assert.equal(menstrualDetails.key, 'menstruation');
assert.equal(menstrualDetails.periodDay, 3);

console.log('cycle-insights-check: ok');
