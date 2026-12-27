// @ts-check
// O que a folha de um item muda na tarefa. As funções alteram a conta recebida; quem chama passa uma cópia, com a
// tarefa dessa mesma cópia.
import { addDays, pk } from '../../utils/dates.js';
import { newId } from '../../utils/ids.js';
import { isNotice, noticeFits } from '../reminders/notices.js';
import { moveToTrash } from '../trash/move.js';
import { focusOn, singleFocusId, withoutFocus } from './day-focus.js';
import {
  baseRepeatOf,
  holdRepeat,
  normalizeRepeatRule,
  releaseRepeat,
  repeatLabel,
  repeatText,
  simplifyRepeatRule,
} from './recurrence.js';

export const TITLE_LENGTH = 200;
export const STEP_LENGTH = 80;
export const NOTES_LENGTH = 5000;
export const TAG_LENGTH = 24;
/** Minutos. */
export const DURATIONS = Object.freeze([15, 30, 45, 60, 90, 120, 180]);

/** @typedef {{ today: string }} Context */

const tidy = (text) =>
  String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
const nextWeekday = (day, weekday) => addDays(day, (weekday - pk(day).getDay() + 7) % 7 || 7);

/** Dias à mão, sem repetir o mesmo dia com dois nomes. */
export function dayOptions(today) {
  const options = [
    { day: today, title: 'Hoje' },
    { day: addDays(today, 1), title: 'Amanhã' },
    { day: nextWeekday(today, 6), title: 'Sábado' },
    { day: nextWeekday(today, 1), title: 'Segunda' },
    { day: '', title: 'Sem data' },
  ];
  return options.filter(({ day }, index) => options.findIndex((other) => other.day === day) === index);
}

/** O dia em que a tarefa aparece: a atrasada aparece hoje. */
const shownDay = (task, today) => (task.dueDate && task.dueDate > today ? task.dueDate : today);
const mainOf = (account, day) => singleFocusId(account.settings.prefs.dayFocus, day);

function setMain(account, task, day) {
  const { prefs } = account.settings;
  prefs.dayFocus = focusOn(withoutFocus(prefs.dayFocus, task.id), day, task.id);
}
function unsetMain({ settings }, task) {
  settings.prefs.dayFocus = withoutFocus(settings.prefs.dayFocus, task.id);
}

function dropLostNotice(task) {
  if (task.notice && !noticeFits(task, task.notice)) delete task.notice;
}

/** Nome apagado por inteiro não vale. */
export function renameTask(task, title) {
  task.title = tidy(title).slice(0, TITLE_LENGTH) || task.title;
}

/**
 * Muda o dia. Numa tarefa que repete, muda só desta vez.
 * @param {any} account
 * @param {any} task
 * @param {string} day vazio tira a data
 * @param {Context} context
 */
export function setDay(account, task, day, { today }) {
  const wasMain = mainOf(account, shownDay(task, today)) === task.id;
  if (day) {
    holdRepeat(task);
    task.dueDate = day;
    releaseRepeat(task);
  } else {
    task.dueDate = null;
    for (const field of ['time', 'moment', 'repeat', 'repeatRule', 'notice']) delete task[field];
  }
  if (!wasMain) return;
  unsetMain(account, task);
  if (day && !mainOf(account, shownDay(task, today))) setMain(account, task, shownDay(task, today));
  else task.priority = 'high';
}

/** @param {any} account @param {any} task @param {string} time `HH:MM`, ou vazio @param {Context} context */
export function setTime(account, task, time, context) {
  delete task.time;
  if (time) {
    delete task.moment;
    task.time = time;
    if (!task.dueDate) setDay(account, task, context.today, context);
  }
  dropLostNotice(task);
}

/** @param {any} account @param {any} task @param {string} moment `manha`, `tarde`, `noite` ou vazio @param {Context} context */
export function setMoment(account, task, moment, context) {
  setTime(account, task, '', context);
  delete task.moment;
  if (!moment) return;
  task.moment = moment;
  if (!task.dueDate) setDay(account, task, context.today, context);
}

/** @param {any} account @param {any} task @param {0 | 1 | 2} value 2 é a principal do dia @param {Context} context */
export function setPriority(account, task, value, context) {
  unsetMain(account, task);
  if (value < 2) {
    task.priority = value ? 'high' : 'normal';
    return;
  }
  if (!task.dueDate) setDay(account, task, context.today, context);
  const day = shownDay(task, context.today);
  const previous = account.tasks.find(({ id }) => id === mainOf(account, day));
  if (previous) previous.priority = 'high';
  setMain(account, task, day);
}

/**
 * As repetições de sempre e, no fim, a da tarefa quando ela é outra.
 * @param {any} task
 * @param {string} [today] vale para a tarefa sem data
 */
export function repeatOptions(task, today = task.dueDate) {
  const day = task.dueDate || today;
  const current = repeatText({ ...task, dueDate: day });
  const usual = ['day', 'weekday', 'week', 'month'].map((value) => ({ value, title: repeatLabel(value, day) }));
  const options = [{ value: 'none', title: 'Não' }, ...usual].map((option) => ({
    ...option,
    selected: current ? option.title === current : option.value === 'none',
  }));
  return options.some(({ selected }) => selected)
    ? options
    : [...options, { value: 'current', title: current, selected: true }];
}

/** @param {any} account @param {any} task @param {string} value um dos valores de `repeatOptions` @param {Context} context */
export function setRepeat(account, task, value, context) {
  if (value === 'current') return;
  delete task.repeatRule;
  delete task.repeat;
  if (value === 'none') return;
  if (!task.dueDate) setDay(account, task, context.today, context);
  if (value === 'weekday' && [0, 6].includes(pk(task.dueDate).getDay()))
    setDay(account, task, nextWeekday(task.dueDate, 1), context);
  task.repeat = value;
}

/** Por onde a montagem começa: a repetição que a tarefa já tem, ou toda semana no dia dela. */
export function ruleOf(task, today) {
  const weekday = pk(task.dueDate || today).getDay();
  const rule = normalizeRepeatRule(task.repeatRule);
  if (rule) return rule;
  if (task.repeat === 'day') return { kind: 'days', every: 1 };
  if (task.repeat === 'month') return { kind: 'months', every: 1 };
  if (task.repeat === 'weekday') return { kind: 'weeks', every: 1, days: [1, 2, 3, 4, 5] };
  return { kind: 'weeks', every: 1, days: [weekday] };
}

/** Grava uma repetição montada. A que dá no mesmo que uma comum vira a comum. */
export function setRepeatRule(account, task, rule, context) {
  const next = normalizeRepeatRule(rule);
  if (!next) return;
  if (!task.dueDate) setDay(account, task, context.today, context);
  task.repeat = baseRepeatOf(next);
  // Toda semana num dia que não é o da tarefa precisa continuar dizendo qual é.
  if (simplifyRepeatRule(next) || next.kind === 'weeks') task.repeatRule = next;
  else delete task.repeatRule;
  if (task.repeatRule) releaseRepeat(task);
}

export function setNotes(task, text) {
  const notes = String(text || '')
    .trim()
    .slice(0, NOTES_LENGTH);
  if (notes) task.notes = notes;
  else delete task.notes;
}

/** As etiquetas em uso, em ordem alfabética. @returns {string[]} */
export const tagsOf = ({ tasks }) =>
  [...new Set(tasks.flatMap(({ tags = [] }) => tags))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

const sameTag = (a, b) => a.toLocaleLowerCase('pt-BR') === b.toLocaleLowerCase('pt-BR');

/** Põe a etiqueta, ou tira se a tarefa já tem. "casa" e "Casa" são a mesma. */
export function toggleTag(account, task, name) {
  const written = tidy(String(name || '').replace(/^[\s#]+/, ''))
    .slice(0, TAG_LENGTH)
    .trim();
  if (!written) return;
  const tag = tagsOf(account).find((other) => sameTag(other, written)) || written;
  const tags = task.tags || [];
  const next = tags.includes(tag) ? tags.filter((other) => other !== tag) : [...tags, tag];
  if (next.length) task.tags = next;
  else delete task.tags;
}

/** @param {any} task @param {number} minutes zero tira */
export function setDuration(task, minutes) {
  if (minutes) task.duration = minutes;
  else delete task.duration;
}

export function addStep(task, title) {
  const text = tidy(title).slice(0, STEP_LENGTH);
  if (text) task.subtasks = [...(task.subtasks || []), { id: newId(), title: text, done: false }];
}

export function removeStep(task, stepId) {
  const rest = (task.subtasks || []).filter((step) => step.id !== stepId);
  if (rest.length) task.subtasks = rest;
  else delete task.subtasks;
}

/** @param {any} task @param {string} value um dos valores de `noticeOptions` */
export function setNotice(task, value) {
  if (isNotice(value)) task.notice = value;
}

/** @param {any} account @param {any} task @param {Date} now */
export function removeTask(account, task, now) {
  unsetMain(account, task);
  moveToTrash(account, { label: `Tarefa: ${task.title}`, collection: 'tasks', ids: [task.id], now });
}
