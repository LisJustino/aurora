// @ts-check
// Fechar a semana: como ela foi, para quando fica o que sobrou e o que importa na próxima.
// Nada muda nas tarefas até a pessoa terminar.
import { addDays, pk } from '../../utils/dates.js';
import { isEventMirror, isListItem } from '../day/describe.js';
import { dayShare, daySummary, pastItems, todayItems } from '../day/items.js';
import { capitalize, joinWords, weekdayName } from '../day/labels.js';
import { postponeTo } from '../day/resolve.js';
import { markWeek, weekToClose } from '../day/reviews.js';
import { addDayEntry } from '../day/write.js';
import { isPaid } from '../finance/calculations.js';
import { habitExpectedDays } from '../habits/insights.js';
import { removeTask, setDay } from './edit-task.js';
import { holidayOn } from './holidays.js';
import { nextRepeat, releaseRepeat } from './recurrence.js';
import { weekSpending } from './week-finance.js';

const WEEK = 7;
const MASCULINE = new Set(['sábado', 'domingo']);

/** @typedef {{ today: string, now: Date }} Context */
/** @typedef {'week' | 'undated' | 'drop' | 'skip'} Leftover */

const daysFrom = (first) => Array.from({ length: WEEK }, (_, index) => addDays(first, index));
/** O que ainda dá para usar da semana que começa. */
function openDays(today) {
  const { next } = weekToClose(today);
  return { start: next < today ? today : next, last: addDays(next, WEEK - 1) };
}
const isWorkday = (day) => ![0, 6].includes(pk(day).getDay()) && !holidayOn(day);
const repeats = (task) => Boolean(task.repeat && task.repeat !== 'none');
const isOwnTask = (task) => !task.done && !isListItem(task) && !isEventMirror(task);

/** "Quarta ficou inteira", "Segunda e sábado ficaram inteiros". */
function wholeDaysText(days) {
  const names = days.map(weekdayName);
  if (!names.length) return '';
  const ending = names.some((name) => MASCULINE.has(name)) ? 'inteiro' : 'inteira';
  const verb = names.length === 1 ? `ficou ${ending}` : `ficaram ${ending}s`;
  return `${capitalize(joinWords(names))} ${verb}`;
}

function spentText({ current, previous, diff }) {
  if (!previous) return '';
  if (!diff) return 'O mesmo que na semana anterior';
  return `${current < previous ? 'Menos' : 'Mais'} que na semana anterior`;
}

/** O hábito que mais andou e, se houver outro, o que mais precisa de atenção. */
function habitMarks({ habits, settings }, first, until) {
  if (!settings.areas.habits) return [];
  const marks = habits
    .filter((habit) => (habit.status || 'active') === 'active')
    .map((habit) => {
      const days = habitExpectedDays(habit, first, until);
      const done = days.filter((day) => habit.completions.includes(day)).length;
      return { name: habit.name, done, total: days.length };
    })
    .filter(({ total }) => total)
    .sort((a, b) => b.done / b.total - a.done / a.total || b.done - a.done);
  return marks.length > 1 ? [marks[0], marks[marks.length - 1]] : marks;
}

/**
 * Como foi a semana, até hoje.
 * @param {any} account
 * @param {{ today: string }} context
 */
export function weekRecap(account, { today }) {
  const { first, last } = weekToClose(today);
  const until = last < today ? last : today;
  // O que atrasou já conta no dia em que era para ter sido feito.
  const ofToday = () => todayItems(account, { today }).filter(({ day, kind }) => day === today && kind !== 'review');
  const perDay = daysFrom(first).map((day) => {
    if (day > today) return [];
    return day === today ? ofToday() : pastItems(account, day);
  });
  const all = daySummary(perDay.flat());
  const shares = perDay.map((items) => (items.length ? dayShare(items) : null));
  const { finance, settings } = account;
  const spending = weekSpending(finance.tx, first, until, isPaid);
  return {
    days: shares,
    done: all.done,
    total: all.total,
    wholeDays: wholeDaysText(daysFrom(first).filter((_, index) => shares[index] === 1)),
    habits: habitMarks(account, first, until),
    spent:
      settings.areas.finances && (spending.current || spending.previous)
        ? { cents: spending.current, note: spentText(spending) }
        : null,
  };
}

/** O atrasado, do mais antigo ao mais novo, e depois o que está sem data. */
export const leftovers = ({ tasks }, today) =>
  tasks
    .filter((task) => isOwnTask(task) && (!task.dueDate || task.dueDate < today))
    .sort((a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9') || (a.createdAt || 0) - (b.createdAt || 0));

/** @returns {{ value: Leftover, title: string }[]} */
export const leftoverOptions = (task) => [
  { value: 'week', title: 'Esta semana' },
  ...(repeats(task)
    ? /** @type {const} */ ([{ value: 'skip', title: 'Pular esta vez' }])
    : /** @type {const} */ ([
        { value: 'undated', title: 'Sem data' },
        { value: 'drop', title: 'Apagar' },
      ])),
];

/** @returns {Leftover} */
export const leftoverChoice = (task, choices) => choices[task.id] || (task.dueDate ? 'week' : 'undated');

/**
 * O dia de cada coisa que sobrou, se a semana for fechada agora. "Esta semana" é o dia útil mais vazio.
 * @param {any} account
 * @param {{ today: string }} context
 * @param {Record<string, Leftover>} choices
 * @returns {Record<string, string>} o dia, vazio para sem data, ou `drop` e `skip`
 */
export function placeLeftovers(account, { today }, choices) {
  const days = daysFrom(weekToClose(today).next).filter((day) => day >= today);
  const workdays = days.filter(isWorkday);
  const slots = workdays.length ? workdays : days;
  const load = new Map(slots.map((day) => [day, account.tasks.filter((t) => !t.done && t.dueDate === day).length]));
  const countOf = (day) => load.get(day) || 0;
  return Object.fromEntries(
    leftovers(account, today).map((task) => {
      const choice = leftoverChoice(task, choices);
      if (choice !== 'week') return [task.id, choice === 'undated' ? '' : choice];
      const day = slots.reduce((best, other) => (countOf(other) < countOf(best) ? other : best));
      load.set(day, countOf(day) + 1);
      return [task.id, day];
    }),
  );
}

/**
 * O que pode ser o mais importante da próxima semana, por dia, com o que está sem data no fim.
 * @returns {{ id: string, title: string, day: string }[]}
 */
export function weekChoices(account, context, choices) {
  const { start, last } = openDays(context.today);
  const places = placeLeftovers(account, context, choices);
  return account.tasks
    .filter(isOwnTask)
    .map((task) => ({ id: task.id, title: task.title, day: places[task.id] ?? task.dueDate }))
    .filter(({ day }) => day === '' || (day >= start && day <= last))
    .sort((a, b) => (a.day || '9').localeCompare(b.day || '9'));
}

/**
 * Aplica as escolhas e marca a semana como fechada.
 * @param {any} account
 * @param {{ choices: Record<string, Leftover>, top: string[], added: any[] }} answers `top` são os ids do que mais
 *   importa e `added` é o que foi escrito na hora, com um `id` provisório
 * @param {Context} context
 */
export function closeWeek(account, { choices, top, added }, context) {
  const { today, now } = context;
  const places = placeLeftovers(account, context, choices);
  const byId = (id) => account.tasks.find((task) => task.id === id);
  for (const [id, place] of Object.entries(places)) {
    const task = byId(id);
    if (place === 'drop') removeTask(account, task, now);
    else if (place === 'skip') {
      Object.assign(task, nextRepeat(task, today));
      releaseRepeat(task);
    } else if (place) postponeTo(account, task, place, context);
    else if (task.dueDate) setDay(account, task, '', context);
  }
  const created = new Map(added.map(({ id, ...entry }) => [id, addDayEntry(account, entry, now)]));
  for (const id of top) {
    const task = byId(created.get(id) || id);
    if (!task) continue;
    task.priority = 'high';
    if (!task.dueDate) setDay(account, task, openDays(today).start, context);
  }
  markWeek(account, today, 'done');
}
