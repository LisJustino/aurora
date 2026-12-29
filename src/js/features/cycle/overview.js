// @ts-check
// O Ciclo hoje: em que dia está, o que vem a seguir e o histórico. As contas são as de `calculations.js`.
import { addDays, dayDiff } from '../../utils/dates.js';
import { cycleAlerts, recurringSignals, signalName, signalWhen } from './ahead.js';
import {
  averagePeriodLength,
  cycleDayNumber,
  cycleHistory,
  cycleStats,
  nextFertileWindow,
  upcomingCycleForecasts,
} from './calculations.js';
import { cycleGoalKind, normalizeCycleGoal, pillPackDay } from './goal.js';
import { cycLabel } from './options.js';
import { cyclePhaseDetails, cycleWheelSegments, periodDayNumber } from './phases.js';

const GUESSED_LENGTH = 28;
const USUAL_PERIOD = 5;
const HISTORY = 7;
const WITH_PILL = ['track', 'perimenopause'];

const PHASES = {
  menstruation: ['Período', 'Fluxo, dor e energia ajudam a reconhecer o seu ritmo.'],
  follicular: ['Fase folicular', 'Energia e foco costumam voltar aos poucos.'],
  fertile: ['Janela fértil estimada', 'Pode variar e não serve para evitar gravidez.'],
  ovulation: ['Ovulação estimada', 'O dia real pode variar. Não serve para evitar gravidez.'],
  luteal: ['Fase lútea', 'Seios sensíveis, inchaço e sono diferente podem aparecer.'],
};

export const goalOf = (account) => normalizeCycleGoal(account.settings.prefs.cycleGoal) || { kind: 'track' };

/** Quem nunca escolheu um objetivo nem anotou nada ainda está começando. */
export const isNewToCycle = ({ settings, cycle, cycleLog }) =>
  !settings.prefs.cycleGoal && !cycle.length && !Object.keys(cycleLog).length;

export const usesPill = (goal) => Boolean(goal.pill) && WITH_PILL.includes(cycleGoalKind(goal));

/** Em que comprimido a cartela está. Nulo para quem não usa. @returns {any} */
export const pillToday = (goal, today) => (usesPill(goal) ? pillPackDay(goal.pill, today) : null);

/**
 * @param {any} account
 * @param {string} today
 */
export function cycleOverview(account, today) {
  const goal = goalOf(account);
  const stats = cycleStats(account.cycleLog, account.cycle, today);
  const onPill = usesPill(goal);
  const lastStart = stats.starts.at(-1) || '';
  const day = cycleDayNumber(today, stats.starts);
  const averagePeriod = averagePeriodLength(stats.starts, stats.set)?.avg || USUAL_PERIOD;
  const length = stats.avg || GUESSED_LENGTH;
  const next = lastStart ? stats.next || addDays(lastStart, GUESSED_LENGTH) : '';
  const estimatesFertility = stats.canEstimateFertility && !onPill;
  const history = cycleHistory(stats.starts, stats.set, HISTORY);
  const fertile = cycleWheelSegments(length, averagePeriod, estimatesFertility).find(({ key }) => key === 'fertile');
  const phase =
    estimatesFertility || stats.set.has(today) ? cyclePhaseDetails({ day: today, cycleDay: day, stats }) : null;
  const [phaseTitle, phaseText] = PHASES[phase?.key] || [];

  return {
    kind: cycleGoalKind(goal),
    stats,
    history,
    day,
    lastStart,
    next,
    /** Dias até o próximo período. Negativo quando já passou da estimativa. */
    distance: next ? dayDiff(next, today) : null,
    periodDay: periodDayNumber(today, stats.set),
    isGuess: !stats.avg,
    phase: phaseTitle ? { title: phaseTitle, text: phaseText } : null,
    fertileWindow: onPill ? null : nextFertileWindow(stats, today),
    forecasts: onPill ? [] : upcomingCycleForecasts(stats, averagePeriod, today),
    arc: {
      day: day || 0,
      length: Math.max(length, day || 0),
      period: Math.max(1, history[0]?.periodLength || averagePeriod),
      fertile: /** @type {[number, number] | null} */ (fertile ? [fertile.startDay, fertile.endDay] : null),
    },
    alerts: cycleAlerts({
      cycleLog: account.cycleLog,
      stats,
      asOfDate: today,
      goalKind: cycleGoalKind(goal),
      onPill,
    }),
    repeats: recurringSignals({ cycleLog: account.cycleLog, stats, asOfDate: today, getLabel: cycLabel }).map(
      (signal) => ({
        category: signal.category,
        value: signal.value,
        title: signalName(signal),
        when: signalWhen(signal),
        count: `em ${signal.cycles} dos últimos ${signal.observed} ciclos`,
      }),
    ),
  };
}
