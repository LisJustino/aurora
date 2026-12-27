// @ts-check
// O mês do Calendário: quanto de cada dia foi resolvido e o que está marcado nos que vêm.
import { addDays, shiftMonth } from '../../utils/dates.js';
import { byOrder, isDatedMoney, isListItem, moneyItem, taskItem } from '../day/describe.js';
import { dayShare, pastDayShare, pastPlans, plannedItems, todayItems } from '../day/items.js';
import { plural } from '../day/labels.js';
import { expectedBills } from '../finance/fixed-bills.js';
import { holidayOn, optionalDayOn } from './holidays.js';
import { nextRepeat, normalizeRepeatRule } from './recurrence.js';

const MONTHS_AHEAD = 12;
const MAX_STEPS = 400;
// Todo dia tem: no mês, só tirariam o lugar do que é daquele dia.
const EVERY_DAY = new Set(['habit', 'pill', 'review']);

/** @typedef {import('../day/describe.js').DayItem} DayItem */
/** @typedef {{ today: string, events?: any[], hasCycle?: boolean }} Context `hasCycle` traz as consultas do Ciclo */

const monthOf = (day) => day.slice(0, 7);

// Tarefa de todo dia encheria o mês inteiro, e a que conta a partir da conclusão ainda não tem a próxima data.
function marksCalendar({ repeat, repeatRule, done, dueDate }) {
  if (done || !dueDate || !repeat || repeat === 'none') return false;
  const rule = normalizeRepeatRule(repeatRule);
  return rule ? rule.kind !== 'after' : repeat !== 'day' && repeat !== 'weekday';
}

/** As próximas vezes de cada tarefa que repete, depois da que já está marcada. @returns {Map<string, any[]>} */
function repeatsByDay(tasks, month) {
  const byDay = new Map();
  for (const task of tasks.filter((candidate) => marksCalendar(candidate) && !isListItem(candidate))) {
    let next = task;
    for (let step = 0; step < MAX_STEPS && monthOf(next.dueDate) <= month; step++) {
      if (next !== task) byDay.set(next.dueDate, [...(byDay.get(next.dueDate) || []), next]);
      next = { ...next, ...nextRepeat(next, next.dueDate) };
    }
  }
  return byDay;
}

const expectedItems = ({ finance, settings }, month) =>
  settings.areas.finances
    ? expectedBills(finance, month)
        .filter((bill) => isDatedMoney(finance, bill))
        .map((bill) => ({ ...moneyItem(bill, bill.date), isFixed: true }))
    : [];

/**
 * O que está marcado para um dia que vem: o que já existe e o que vai se repetir nele.
 * @param {any} account
 * @param {string} day
 * @param {Context} context
 * @returns {DayItem[]}
 */
export function markedItems(account, day, { today, events = [], hasCycle = false }) {
  const repeats = repeatsByDay(account.tasks, monthOf(day)).get(day) || [];
  return [
    ...plannedItems(account, day, { today, events, hasCycle }),
    ...repeats.map((task) => taskItem(task, day)),
    ...expectedItems(account, monthOf(day)).filter((item) => item.day === day),
  ].sort(byOrder);
}

/**
 * Cada dia do mês. `share` é quanto foi resolvido, de 0 a 1: nulo no dia sem nada, e zero no que vem com algo marcado.
 * `count` é quanto há marcado num dia que vem, `items` é o que tem data nele, e `holiday` é o nome do feriado
 * ou do ponto facultativo, e `isOptional` separa os dois.
 * @param {any} account
 * @param {string} month `AAAA-MM`
 * @param {Context} context
 * @returns {Map<string, { share: number | null, count: number, items: DayItem[], holiday: string, isOptional: boolean }>}
 */
export function monthDays(account, month, { today, events = [], hasCycle = false }) {
  const repeats = repeatsByDay(account.tasks, month);
  const expected = expectedItems(account, month);
  const describe = (day) => {
    if (day < today) return { share: pastDayShare(account, day), count: 0, items: pastPlans(account, day, events) };
    if (day === today) {
      const all = todayItems(account, { today, events, hasCycle });
      // O que atrasou fica no dia em que estava.
      return {
        share: dayShare(all),
        count: 0,
        items: all.filter((item) => !EVERY_DAY.has(item.kind) && item.day === day),
      };
    }
    const items = [
      ...plannedItems(account, day, { today, events, hasCycle }),
      ...(repeats.get(day) || []).map((task) => taskItem(task, day)),
      ...expected.filter((item) => item.day === day),
    ].sort(byOrder);
    return { share: items.length ? 0 : null, count: items.length, items };
  };
  const days = new Map();
  for (let day = `${month}-01`; monthOf(day) === month; day = addDays(day, 1)) {
    const optional = optionalDayOn(day);
    days.set(day, { ...describe(day), holiday: holidayOn(day) || optional, isOptional: Boolean(optional) });
  }
  return days;
}

/**
 * Do primeiro mês com algo registrado até um ano à frente.
 * @returns {{ first: string, last: string }}
 */
export function calendarLimits({ tasks, habits, finance }, today) {
  const dates = [
    ...tasks.map((task) => task.dueDate),
    ...finance.tx.map((tx) => tx.date),
    ...habits.flatMap((habit) => habit.completions),
  ].filter(Boolean);
  const first = dates.reduce(
    (earliest, date) => (date < earliest ? date : earliest),
    addDays(`${monthOf(today)}-01`, -1),
  );
  return { first: monthOf(first), last: shiftMonth(monthOf(today), MONTHS_AHEAD) };
}

/**
 * Se dá para levar a tarefa que aparece em `day` para outro dia. A próxima vez de uma que repete ainda não existe:
 * mudar ali mexeria na vez de agora. Sem `day`, ela está em "Sem data".
 * @param {any} account
 * @param {string} key
 * @param {{ day: string, today: string }} view
 */
export function canMoveFrom(account, key, { day, today }) {
  if (!key.startsWith('task:')) return false;
  const task = account.tasks.find(({ id }) => id === key.slice('task:'.length));
  if (!task || task.done) return false;
  return !task.dueDate || task.dueDate === day || (day === today && task.dueDate < today);
}

/** @param {number} share */
export function dayState(share) {
  if (share === 1) return 'dia resolvido';
  if (share > 0.6) return 'quase tudo resolvido';
  if (share > 0.4) return 'metade resolvida';
  return share > 0 ? 'um pouco resolvido' : 'nada resolvido';
}

/** @param {{ day: string, today: string, share: number | null, count?: number }} view `count` é quanto há num dia que vem */
export function dayNote({ day, today, share, count = 0 }) {
  if (share === null) return '';
  return day > today ? plural(count, 'coisa marcada', 'coisas marcadas') : dayState(share);
}
