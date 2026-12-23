// @ts-check
// Fechar a semana e fechar o ano: quando cada um entra no dia e como fica marcado.
import { addDays, pk, weekStart } from '../../utils/dates.js';

const SUNDAY = 0;
const LAST_DAY_OF_YEAR = '12-31';

/**
 * De quinta a domingo fecha a semana atual. De segunda a quarta ainda dá para fechar a que passou.
 * @param {string} today
 * @returns {{ first: string, last: string, next: string }} `next` é a segunda-feira da semana seguinte
 */
export function weekToClose(today) {
  const monday = weekStart(today, 1);
  const isEarly = [1, 2, 3].includes(pk(today).getDay());
  const next = isEarly ? monday : addDays(monday, 7);
  return { first: addDays(next, -7), last: addDays(next, -1), next };
}

// `weekOf` é a segunda da semana que começa, como no app anterior.
export const isWeekClosed = ({ settings }, today) => settings.prefs.weekPlan?.weekOf === weekToClose(today).next;

/** @param {any} account @param {string} today @param {'done' | 'skipped' | ''} status vazio reabre */
export function markWeek({ settings }, today, status) {
  settings.prefs.weekPlan = status ? { weekOf: weekToClose(today).next, status, taskId: '' } : null;
}

export const isYearClosed = ({ settings }, year) => (settings.prefs.closedYears || []).includes(year);

/** @param {any} account @param {string} year @param {boolean} isClosed */
export function markYear({ settings }, year, isClosed) {
  const others = (settings.prefs.closedYears || []).filter((other) => other !== year);
  settings.prefs.closedYears = isClosed ? [...others, year] : others;
}

/** O que há para fechar neste dia. @param {any} account @param {string} today */
export function dueReviews(account, today) {
  const year = today.slice(0, 4);
  return [
    ...(pk(today).getDay() === SUNDAY
      ? [{ id: 'semana', title: 'Fechar a semana', icon: 'sun', done: isWeekClosed(account, today) }]
      : []),
    ...(today.endsWith(LAST_DAY_OF_YEAR)
      ? [{ id: 'virada', title: `Fechar ${year}`, icon: 'flag', done: isYearClosed(account, year) }]
      : []),
  ];
}

/** Marcado no círculo, some do dia sem passar pelas perguntas. */
export function toggleReview(account, { id, done }, today) {
  if (id === 'semana') markWeek(account, today, done ? '' : 'skipped');
  else markYear(account, today.slice(0, 4), !done);
}
