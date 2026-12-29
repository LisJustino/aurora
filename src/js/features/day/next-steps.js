// @ts-check
// Depois de um dia resolvido: a pergunta do resumo da manhã (uma vez só) e o próximo passo (um hábito, se ainda não há nenhum).
import { daySummary } from './items.js';

/** @param {any[]} items */
export function isSolvedDay(items) {
  const { total, left } = daySummary(items);
  return total > 0 && left === 0;
}

/**
 * @param {any} prefs
 * @param {any[]} items
 */
export function summaryOfferDue(prefs, items) {
  return isSolvedDay(items) && !prefs?.summaryOffered && !prefs?.reminders?.on;
}

/**
 * @param {any} account
 * @param {any[]} items
 */
export function nextStepDue(account, items) {
  const { areas, prefs } = account.settings;
  return isSolvedDay(items) && areas.habits === true && account.habits.length === 0 && !prefs?.nextStepDismissed;
}
