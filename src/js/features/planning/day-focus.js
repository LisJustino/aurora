// @ts-check
// A principal de cada dia, guardada nas preferências: { 'AAAA-MM-DD': { ids: [id] } }, só os últimos 60 dias.
// Contas antigas podem ter até três ids num dia. Vale o primeiro.
import { isDay } from '../../utils/dates.js';

const KEEP_DAYS = 60;

/** @typedef {Record<string, { ids: string[], closed?: boolean }>} DayFocus */

/** @returns {DayFocus} */
export function normalizeDayFocus(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const days = Object.entries(value)
    .filter(([day, entry]) => isDay(day) && Array.isArray(entry?.ids) && typeof entry.ids[0] === 'string')
    .sort(([a], [b]) => a.localeCompare(b));
  return Object.fromEntries(days.slice(-KEEP_DAYS));
}

/** @param {unknown} dayFocus @param {string} day */
export const singleFocusId = (dayFocus, day) => normalizeDayFocus(dayFocus)[day]?.ids[0] || '';

/** @param {unknown} dayFocus @param {string} day @param {string} id */
export const focusOn = (dayFocus, day, id) => ({ ...normalizeDayFocus(dayFocus), [day]: { ids: [id] } });

/** @param {unknown} dayFocus @param {string} id @returns {DayFocus} */
export const withoutFocus = (dayFocus, id) =>
  Object.fromEntries(Object.entries(normalizeDayFocus(dayFocus)).filter(([, { ids }]) => ids[0] !== id));
