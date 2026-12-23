// @ts-check
// Se um registro que vem de fora, de um arquivo, tem o formato que a conta aceita.
import { isPlainObject } from '../../core/data-integrity.js';
import { isDay } from '../../utils/dates.js';
import { isValidCycleSexualLog, isValidCycleSocialLog, isValidCycleTrackingLog } from '../cycle/log.js';
import { isValidAccountType } from '../finance/accounts.js';
import { isValidHabit } from '../habits/model.js';
import { normalizeRepeatRule, REPEATS } from '../planning/recurrence.js';
import { normalizeRemind } from '../planning/reminders.js';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const isText = (value) => typeof value === 'string';
const isId = (value) => isText(value) && value.trim().length > 0;
const isFlag = (value) => typeof value === 'boolean';
const isMoment = (value) => isText(value) && Number.isFinite(Date.parse(value));
const isCents = (value) => Number.isSafeInteger(value);
const isPositive = (value) => isCents(value) && value > 0;
const isMonthDay = (value) => Number.isInteger(value) && value >= 0 && value <= 31;
const oneOf = (values) => (value) => values.includes(value);
const listOf = (check) => (value) => Array.isArray(value) && value.every(check);
/** Campo que pode faltar. */
const maybe = (check) => (value) => value === undefined || value === null || check(value);

/** @param {Record<string, (value: any) => boolean>} fields */
const shape = (fields) => (record) =>
  isPlainObject(record) && Object.entries(fields).every(([key, check]) => check(record[key]));

const step = shape({ title: isText, id: maybe(isId), done: maybe(isFlag) });

export const isTask = shape({
  id: isId,
  title: isText,
  done: maybe(isFlag),
  dueDate: maybe(isDay),
  priority: maybe(oneOf(['low', 'normal', 'high'])),
  time: maybe((value) => TIME.test(value)),
  repeat: maybe((value) => Object.hasOwn(REPEATS, value)),
  repeatRule: maybe((value) => normalizeRepeatRule(value) !== null),
  remind: maybe((value) => normalizeRemind(value) !== null),
  doneAt: maybe(isMoment),
  createdAt: maybe(Number.isFinite),
  list: maybe(isText),
  icon: maybe(isText),
  notes: maybe(isText),
  tags: maybe(listOf(isText)),
  subtasks: maybe(listOf(step)),
});
const isWater = shape({ id: isId, ml: (value) => Number.isFinite(value) && value > 0, at: isMoment });
const isAccount = shape({
  id: isId,
  name: isText,
  type: isValidAccountType,
  initialCents: isCents,
  limitCents: maybe((value) => isCents(value) && value >= 0),
  closingDay: maybe(isMonthDay),
  dueDay: maybe(isMonthDay),
  linkedAccountId: maybe(isId),
});
const isTransaction = (record) =>
  shape({
    id: isId,
    type: oneOf(['in', 'out', 'tr']),
    accountId: isId,
    cents: isPositive,
    date: isDay,
    settledDate: maybe(isDay),
    category: maybe(isText),
    desc: maybe(isText),
    paid: maybe(isFlag),
    toAccountId: maybe(isId),
  })(record) &&
  (record.type !== 'tr' || isId(record.toAccountId));
const isObjective = shape({
  id: isId,
  name: isId,
  targetCents: isPositive,
  savedCents: (value) => isCents(value) && value >= 0,
  deadline: maybe((value) => value === '' || isDay(value)),
});
const isRecurring = shape({
  id: isId,
  type: oneOf(['in', 'out']),
  accountId: isId,
  category: isText,
  cents: isPositive,
  day: (value) => isMonthDay(value) && value > 0,
  startYM: (value) => MONTH.test(value),
  lastYM: maybe((value) => MONTH.test(value)),
});
const isPeriod = shape({ start: isDay, end: maybe(isDay) });
const isCycleDay = (log) =>
  shape({
    flow: maybe(isText),
    energy: maybe(isText),
    sleep: maybe(isText),
    discharge: maybe(isText),
    note: maybe(isText),
    pain: maybe(listOf(isText)),
    mood: maybe(listOf(isText)),
    digestion: maybe(listOf(isText)),
    skin: maybe(listOf(isText)),
  })(log) &&
  isValidCycleSocialLog(log) &&
  isValidCycleTrackingLog(log) &&
  isValidCycleSexualLog(log);
const isDiaryPage = shape({
  date: isDay,
  text: (value) => isText(value) && value.length <= 20000,
  mood: maybe((value) => Number.isInteger(value) && value >= 1 && value <= 5),
});
const isCheckin = shape({ date: isDay });
const isWeight = shape({ id: isId, date: isDay, kg: (value) => value >= 20 && value <= 400 });
const isGymTemplate = shape({ id: isId, name: isText, exercises: listOf(isText) });
const isGymLog = shape({ id: isId, date: isDay });

const byDay = (check) => (value) =>
  isPlainObject(value) && Object.entries(value).every(([day, log]) => isDay(day) && check(log));

/** Cada parte da conta e como conferir. */
export const PARTS = {
  tasks: listOf(isTask),
  habits: listOf(isValidHabit),
  water: listOf(isWater),
  finance: shape({
    accounts: listOf(isAccount),
    tx: listOf(isTransaction),
    goals: maybe(listOf(isObjective)),
    recurring: maybe(listOf(isRecurring)),
    budgets: maybe((value) => isPlainObject(value) && Object.values(value).every((limit) => isPositive(limit?.cents))),
  }),
  cycle: listOf(isPeriod),
  cycleLog: byDay(isCycleDay),
  diary: listOf(isDiaryPage),
  checkins: listOf(isCheckin),
  weight: listOf(isWeight),
  gym: shape({ templates: listOf(isGymTemplate), logs: listOf(isGymLog) }),
};
