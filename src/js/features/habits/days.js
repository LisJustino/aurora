// @ts-check
// Os dias de um hábito: quanto foi feito em cada um e como corrigir um que passou.
import { addDays, dayDiff } from '../../utils/dates.js';
import { habitItem } from '../day/describe.js';
import { amountLabel } from '../day/labels.js';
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

const MAX_CHOICES = 20;
const STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];

/**
 * Os totais que dá para escolher de uma vez, de zero até a meta. Meta grande vai de 5 em 5, de 10 em 10.
 * @param {number} total @param {number} done o que já foi, que aparece mesmo fora do passo
 */
export function amountChoices(total, done) {
  const step = STEPS.find((size) => total / size <= MAX_CHOICES) || STEPS[STEPS.length - 1];
  const values = Array.from({ length: Math.floor(total / step) + 1 }, (_, index) => index * step);
  return [...new Set([...values, done, total])].sort((a, b) => a - b);
}

/** "1.250 de 2.000 ml", "12 dias seguidos", "4 de 7" ou "12 dias sem". */
export function habitNote(habit, account, today) {
  if (isAvoid(habit)) {
    const { current } = habitAvoidRun(habit, today);
    return `${current} ${current === 1 ? 'dia' : 'dias'} sem`;
  }
  const { amount, rhythm } = habitItem(habit, account, today);
  if (amount) return amountLabel(amount);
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
  const { amount } = item;
  if (amount) addAmount(account, item, item.done ? -amount.done : amount.total - amount.done, { today: day, now });
  else toggleItem(account, item, { today: day, now });
  return !item.done;
}
