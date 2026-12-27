// @ts-check
// O que pertence a cada dia, numa lista só, na ordem do relógio.
import { addDays, isoDay } from '../../utils/dates.js';
import { appointmentItems, cycleItems } from '../cycle/day-items.js';
import { isPaid } from '../finance/calculations.js';
import { habitDayOverview } from '../habits/model.js';
import { normalizeDayFocus } from '../planning/day-focus.js';
import { dueReviews } from './reviews.js';
import {
  byOrder,
  comingInvoices,
  eventItem,
  habitItem,
  habitItems,
  invoiceItems,
  isDatedMoney,
  isEventMirror,
  isListItem,
  moneyItem,
  reviewItem,
  taskItem,
  wasWaiting,
} from './describe.js';

/** @typedef {import('./describe.js').DayItem} DayItem */

const isDayTask = (task) => !isListItem(task) && !isEventMirror(task);

/** Conta que começou agora ainda não tem semana nem ano para fechar. */
const hasPastWeek = (account, today) =>
  [1, 2, 3, 4, 5, 6].some((distance) => pastDayShare(account, addDays(today, -distance)) !== null);

function reviewItems(account, today) {
  const reviews = dueReviews(account, today);
  return reviews.length && hasPastWeek(account, today) ? reviews.map((review) => reviewItem(review, today)) : [];
}

/**
 * Itens de hoje: o que é de hoje, o que atrasou e o que foi resolvido hoje.
 * @param {any} account dados da conta, no formato de `RelationalAccountStore`
 * @param {{ today: string, now?: Date, events?: any[], resolved?: Set<string>, hasCycle?: boolean }} options `resolved` guarda o
 * que foi resolvido nesta visita e, pela data, pareceria um gasto comum. Com `now`, o compromisso que acabou sai do que falta
 * @returns {DayItem[]}
 */
export function todayItems(account, { today, now, events = [], resolved = new Set(), hasCycle = false }) {
  const { tasks, finance, settings } = account;
  const focus = normalizeDayFocus(settings.prefs.dayFocus);
  const money = settings.areas.finances
    ? finance.tx.filter(
        (tx) =>
          isDatedMoney(finance, tx) &&
          (isPaid(tx) ? tx.settledDate === today && (wasWaiting(tx, today) || resolved.has(tx.id)) : tx.date <= today),
      )
    : [];
  return [
    ...tasks
      .filter((task) => task.dueDate && isDayTask(task))
      .filter((task) =>
        task.dueDate === today ? true : task.dueDate < today && (!task.done || isoDay(task.doneAt) === today),
      )
      .map((task) => taskItem(task, today, focus)),
    ...events.filter((event) => event.day === today).map((event) => eventItem(event, tasks, now)),
    ...money.map((tx) => moneyItem(tx, today)),
    ...(settings.areas.finances ? invoiceItems(finance, today) : []),
    ...habitItems(account, today),
    ...(hasCycle ? cycleItems(account, today) : []),
    ...reviewItems(account, today),
  ].sort(byOrder);
}

/**
 * Um item pela chave, seja de que dia for. Hábito e fatura vêm como estão hoje.
 * @param {any} account
 * @param {string} key
 * @param {{ today: string, events?: any[], hasCycle?: boolean }} context
 * @returns {DayItem | undefined}
 */
export function itemByKey(account, key, { today, events = [], hasCycle = false }) {
  const { tasks, habits, finance, settings } = account;
  const [kind] = key.split(':', 1);
  const id = key.slice(kind.length + 1);
  const own = (list) => list.find((record) => record.id === id);
  if (kind === 'task') {
    const task = own(tasks);
    return task && taskItem(task, today, normalizeDayFocus(settings.prefs.dayFocus));
  }
  if (kind === 'event') return events.map((event) => eventItem(event, tasks)).find((item) => item.key === key);
  if (kind === 'habit') {
    const habit = own(habits);
    return habit && habitItem(habit, account, today);
  }
  if (kind === 'pill') return hasCycle ? cycleItems(account, today).find((item) => item.key === key) : undefined;
  if (kind === 'appointment') return hasCycle ? appointmentItems(account).find((item) => item.key === key) : undefined;
  if (kind === 'invoice')
    return [...invoiceItems(finance, today), ...comingInvoices(finance, today)].find((item) => item.key === key);
  const tx = own(finance.tx);
  return tx && moneyItem(tx, today);
}

/**
 * O que já está marcado para um dia que ainda não chegou. Hábito não entra: ele é de todo dia.
 * @param {any} account
 * @param {string} day
 * @param {{ today: string, events?: any[], hasCycle?: boolean }} options
 * @returns {DayItem[]}
 */
export function plannedItems(account, day, { today, events = [], hasCycle = false }) {
  const { tasks, finance, settings } = account;
  const focus = normalizeDayFocus(settings.prefs.dayFocus);
  const money = settings.areas.finances
    ? [
        ...finance.tx
          .filter((tx) => isDatedMoney(finance, tx) && !isPaid(tx) && tx.date === day)
          .map((tx) => moneyItem(tx, day)),
        ...comingInvoices(finance, today).filter((invoice) => invoice.day === day),
      ]
    : [];
  return [
    ...tasks
      .filter((task) => task.dueDate === day && !task.done && isDayTask(task))
      .map((task) => taskItem(task, day, focus)),
    ...events.filter((event) => event.day === day).map((event) => eventItem(event, tasks)),
    ...money,
    ...(hasCycle ? appointmentItems(account).filter((item) => item.day === day && !item.done) : []),
  ].sort(byOrder);
}

/** O que contava num dia que passou: tarefa daquele dia e conta que estava marcada para ele. */
const pastTasks = ({ tasks }, day) => tasks.filter((task) => task.dueDate === day && isDayTask(task));
const pastMoney = ({ finance, settings }, day) =>
  settings.areas.finances
    ? finance.tx.filter((tx) => tx.date === day && isDatedMoney(finance, tx) && (tx.recId || !isPaid(tx)))
    : [];

/** O que estava marcado para um dia que passou, sem os hábitos. @returns {DayItem[]} */
export const pastPlans = (account, day, events = []) =>
  [
    ...pastTasks(account, day).map((task) => taskItem(task, day)),
    ...events.filter((event) => event.day === day).map((event) => eventItem(event, account.tasks)),
    ...pastMoney(account, day).map((tx) => moneyItem(tx, day)),
  ].sort(byOrder);

/**
 * O que havia num dia que passou, feito ou não.
 * @returns {DayItem[]}
 */
export const pastItems = (account, day, events = []) =>
  [...pastPlans(account, day, events), ...habitItems(account, day)].sort(byOrder);

/** Tarefas que esperam um dia, na ordem em que foram escritas. @returns {DayItem[]} */
export const undatedTasks = ({ tasks }, today) =>
  tasks
    .filter((task) => !task.dueDate && !task.done && isDayTask(task))
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
    .map((task) => taskItem(task, today));

/** @param {DayItem[]} items */
export function daySummary(items) {
  const done = items.filter((item) => item.done).length;
  return { total: items.length, done, left: items.length - done };
}

/** Quanto do item já foi feito, de 0 a 1. Nulo quando ele só tem feito ou não feito. */
export function itemProgress(item) {
  if (item.done) return 1;
  if (item.amount) return Math.min(1, item.amount.done / item.amount.total);
  if (item.steps?.length) return item.steps.filter((step) => step.done).length / item.steps.length;
  return null;
}

/** Quanto do dia já foi, de 0 a 1, contando pela metade o que está pela metade. @param {DayItem[]} items */
export const dayShare = (items) =>
  items.length ? items.reduce((sum, item) => sum + (itemProgress(item) || 0), 0) / items.length : 0;

/** Quanto de um dia que passou foi resolvido, de 0 a 1. Nulo quando não havia nada marcado. */
export function pastDayShare(account, day) {
  const { habits, settings } = account;
  const marks = [
    ...pastTasks(account, day).map((task) => task.done === true),
    ...pastMoney(account, day).map((tx) => isPaid(tx)),
  ];
  const { completed, planned } = settings.areas.habits ? habitDayOverview(habits, day) : { completed: 0, planned: 0 };
  const total = marks.length + planned;
  return total ? (marks.filter(Boolean).length + completed) / total : null;
}

/** Tudo o que falta pagar, com o que já venceu. @returns {DayItem[]} */
export function openBills({ finance, settings }, today) {
  if (!settings.areas.finances) return [];
  return [
    ...finance.tx
      .filter((tx) => tx.type === 'out' && !isPaid(tx) && isDatedMoney(finance, tx))
      .map((tx) => moneyItem(tx, today)),
    ...invoiceItems(finance, today).filter((invoice) => !invoice.done),
    ...comingInvoices(finance, today),
  ];
}

/** Próximas contas e faturas, da mais perto para a mais longe. */
export function upcomingBills({ finance, settings }, today, limit = 4) {
  if (!settings.areas.finances) return [];
  const bills = finance.tx
    .filter((tx) => tx.type === 'out' && tx.date > today && !isPaid(tx) && isDatedMoney(finance, tx))
    .map((tx) => moneyItem(tx, today));
  return [...bills, ...comingInvoices(finance, today)].sort((a, b) => a.day.localeCompare(b.day)).slice(0, limit);
}
