// @ts-check
import { dataset, h, raw } from '../utils/dom.js';
import { icon } from './icons.js';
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

const dot = (/** @type {number | null} */ share, initial) =>
  h`<i class="habit-dot" data-state="${share === null ? 'none' : stateOf(share)}"></i><small aria-hidden="true">${initial}</small>`;

/** O botão grande de hoje. @param {HabitDay} day */
function todayMark({ share: given, label, data, counts }) {
  const share = given ?? 0;
  const role = !counts && raw(` role="checkbox" aria-checked="${stateOf(share)}"`);
  return h`<button class="habit-check ${share >= 1 && 'is-on'}" type="button"${role} aria-label="${label}"${dataset(data)}>${icon(share >= 1 ? 'check-lg' : 'plus-lg')}</button>`;
}

/**
 * Um hábito num cartão da cor dele: o nome, o botão de hoje e os sete dias, com hoje no fim.
 * @param {{ color: string, head: unknown, days: (HabitDay & { initial: string })[] }} habit
 */
export function habitCard({ color, head, days }) {
  const today = days[days.length - 1];
  return h`<div class="habit-card" style="--hue:${color}"><div class="habit-top">${head}${todayMark(today)}</div>
    <div class="habit-dots">${days.map(({ share, label, data, initial }, index) => {
      if (index === days.length - 1) return h`<span class="is-today" aria-hidden="true">${dot(share, initial)}</span>`;
      if (share === null)
        return h`<span role="img" aria-label="${label}, ainda não existia">${dot(share, initial)}</span>`;
      return h`<button type="button" role="checkbox" aria-checked="${stateOf(share)}" aria-label="${label}"${dataset(data)}>${dot(share, initial)}</button>`;
    })}</div></div>`;
}

/** Quatro semanas, com hoje no fim. @param {string} label @param {{ initial: string }[]} weekdays @param {HabitDay[]} days */
export const habitMonth = (label, weekdays, days) =>
  h`<div class="day-suns" role="group" aria-label="${label}">${weekdays.map(
    ({ initial }) => h`<small aria-hidden="true">${initial}</small>`,
  )}${days.map((day, index) => dayMark(day, index === days.length - 1 && !day.share))}</div>`;
