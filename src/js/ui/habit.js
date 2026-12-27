// @ts-check
import { dataset, h, raw } from '../utils/dom.js';
import { markSun } from './sun.js';

/**
 * @typedef {object} HabitDay
 * @property {number | null} share de 0 a 1. Nulo é de antes de o hábito existir: aparece, mas não marca
 * @property {string} label
 * @property {Record<string, string | number>} [data]
 * @property {boolean} [counts] soma ou abre a escolha do total, em vez de marcar
 */

const stateOf = (share) => (share >= 1 ? 'true' : share > 0 ? 'mixed' : 'false');

/** O sol de um dia, que marca e desmarca. @param {HabitDay} day @param {boolean} [isPending] ainda dá tempo de fazer */
export function dayMark({ share, label, data, counts }, isPending = false) {
  if (share === null) return h`<span role="img" aria-label="${label}, ainda não existia">${markSun(0)}</span>`;
  const role = !counts && raw(` role="checkbox" aria-checked="${stateOf(share)}"`);
  return h`<button class="${isPending && 'is-pending'}" type="button"${role} aria-label="${label}"${dataset(data)}>${markSun(share)}</button>`;
}

/** Os sete últimos dias, com hoje no fim. @param {HabitDay[]} days */
export const habitWeek = (days) =>
  h`<div class="week-suns">${days.map((day, index) => dayMark(day, index === days.length - 1 && !day.share))}</div>`;

/** Quatro semanas, com hoje no fim. @param {string} label @param {{ initial: string }[]} weekdays @param {HabitDay[]} days */
export const habitMonth = (label, weekdays, days) =>
  h`<div class="day-suns" role="group" aria-label="${label}">${weekdays.map(
    ({ initial }) => h`<small aria-hidden="true">${initial}</small>`,
  )}${days.map((day, index) => dayMark(day, index === days.length - 1 && !day.share))}</div>`;
