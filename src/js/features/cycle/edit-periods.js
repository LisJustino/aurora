// @ts-check
// Começar, terminar, corrigir e apagar um período. As funções alteram a conta recebida; quem chama passa uma cópia.
import { addDays, dayDiff, shortDate } from '../../utils/dates.js';
import { moveToTrash } from '../trash/move.js';
import { cyclePeriodKey, MAX_CYCLE_PERIOD_DAYS } from './period.js';

export const USUAL_DAYS = 5;
const CLOSE = 10;

const lastDayOf = ({ start }) => addDays(start, MAX_CYCLE_PERIOD_DAYS - 1);
const isLatest = (account, start) => account.cycle.every((period) => period.start <= start);

/** O período que ainda não terminou. */
export const openPeriod = ({ cycle }, today) =>
  cycle.find((period) => !period.end && period.start <= today && lastDayOf(period) >= today);

/** Por que a data não serve, ou vazio. @param {any} account @param {string} start @param {string} today @param {string} [except] */
export function startProblem({ cycle }, start, today, except = '') {
  if (!start) return 'Falta o dia em que começou.';
  if (start > today) return 'Esse dia ainda não chegou.';
  const isTaken = cycle.some((other) => other.start !== except && Math.abs(dayDiff(other.start, start)) < CLOSE);
  return isTaken ? 'Já existe um período perto dessa data.' : '';
}

/** Começou há poucos dias: continua aberto até a pessoa dizer que terminou. */
export function startPeriod(account, start, today) {
  for (const period of account.cycle)
    if (!period.end && period.start < start) {
      const eve = addDays(start, -1);
      period.end = eve < lastDayOf(period) ? eve : lastDayOf(period);
    }
  const isOpen = dayDiff(today, start) < USUAL_DAYS && isLatest(account, start);
  account.cycle.push({ start, end: isOpen ? null : addDays(start, USUAL_DAYS - 1) });
}

export function endPeriod(account, today) {
  const period = openPeriod(account, today);
  if (period) period.end = today;
}

/** @param {any} account @param {string} original quando começava antes da correção. Vazio cria um @param {{ start: string, days: number }} change */
export function savePeriod(account, original, { start, days }, today) {
  const end = addDays(start, days - 1);
  const period = { start, end: end > today ? null : end };
  const current = account.cycle.find((other) => other.start === original);
  if (current) Object.assign(current, period);
  else account.cycle.push(period);
}

export function removePeriod(account, start, now) {
  const period = account.cycle.find((other) => other.start === start);
  if (!period) return;
  moveToTrash(account, {
    label: `Período: ${shortDate(start)}`,
    collection: 'cycle',
    ids: [cyclePeriodKey(period)],
    now,
    keyOf: cyclePeriodKey,
  });
}
