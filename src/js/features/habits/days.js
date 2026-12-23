// @ts-check
// Os dias de um hábito: quanto foi feito em cada um e como corrigir um que passou.
import { addDays, dayDiff } from '../../utils/dates.js';
import { habitItem } from '../day/describe.js';
import { addAmount, toggleItem } from '../day/resolve.js';
import { habitStartedOnOrBefore } from './dates.js';
import { habitAvoidRun, toggleHabitSlip } from './extras.js';
import { habitKind } from './model.js';

export const isAvoid = (habit) => habitKind(habit) === 'avoid';

/** Quem quer evitar algo cumpre o dia sem fazer nada. O que se marca é a recaída. */
function shareOf(habit, account, day) {
  if (!habitStartedOnOrBefore(habit, day)) return null;
  if (isAvoid(habit)) return habit.slips?.includes(day) ? 0 : 1;
  const { done, amount } = habitItem(habit, account, day);
  return done || !amount ? Number(done) : Math.min(1, amount.done / amount.total);
}

/**
 * Do dia mais antigo até hoje.
 * @param {any} habit @param {any} account @param {string} today @param {number} count
 * @returns {{ day: string, share: number | null }[]} `share` de 0 a 1. Nulo é de antes de o hábito existir
 */
export const habitDays = (habit, account, today, count) =>
  Array.from({ length: count }, (_, index) => {
    const day = addDays(today, index - count + 1);
    return { day, share: shareOf(habit, account, day) };
  });

/** "5 de 8 copos", "12 dias seguidos", "4 de 7" ou "12 dias sem". */
export function habitNote(habit, account, today) {
  if (isAvoid(habit)) {
    const { current } = habitAvoidRun(habit, today);
    return `${current} ${current === 1 ? 'dia' : 'dias'} sem`;
  }
  const { amount, rhythm } = habitItem(habit, account, today);
  if (amount) return `${amount.done} de ${amount.total} ${amount.unit}`;
  const { streak = 0, lastDays = 0 } = rhythm || {};
  if (streak > 6) return `${streak} dias seguidos`;
  return lastDays ? `${lastDays} de 7` : 'começa hoje';
}

/**
 * Marca o dia inteiro ou desmarca. Muda a conta recebida.
 * @param {any} account @param {string} id @param {string} day @param {{ today: string, now: Date }} context
 * @returns {boolean} se o dia ficou cumprido
 */
export function toggleHabitDay(account, id, day, { today, now }) {
  const habit = account.habits.find((other) => other.id === id);
  if (!habit || dayDiff(day, today) > 0) return false;
  if (isAvoid(habit)) return !toggleHabitSlip(habit, day);
  const item = habitItem(habit, account, day);
  if (item.done && item.amount) addAmount(account, item, -item.amount.done, { today: day, now });
  else toggleItem(account, item, { today: day, now });
  return !item.done;
}
