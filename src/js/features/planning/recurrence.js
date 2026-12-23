import { dk, pk } from '../../utils/dates.js';

export const REPEATS = {
  none: 'Nunca',
  day: 'Todo dia',
  weekday: 'Dias úteis',
  week: 'Toda semana',
  month: 'Todo mês',
  year: 'Todo ano',
};

export function nextDue(date, repeat) {
  const nextDate = pk(date);
  if (repeat === 'day') nextDate.setDate(nextDate.getDate() + 1);
  else if (repeat === 'weekday') {
    do {
      nextDate.setDate(nextDate.getDate() + 1);
    } while (nextDate.getDay() === 0 || nextDate.getDay() === 6);
  } else if (repeat === 'week') {
    nextDate.setDate(nextDate.getDate() + 7);
  } else if (repeat === 'month' || repeat === 'year') {
    const day = nextDate.getDate();
    nextDate.setDate(1);
    nextDate.setMonth(nextDate.getMonth() + (repeat === 'month' ? 1 : 12));
    nextDate.setDate(Math.min(day, new Date(nextDate.getFullYear(), nextDate.getMonth() + 1, 0).getDate()));
  }
  return dk(nextDate);
}

const WEEKDAY_WORDS = [
  ['domingo', 0],
  ['segunda', 1],
  ['terça', 2],
  ['terca', 2],
  ['quarta', 3],
  ['quinta', 4],
  ['sexta', 5],
  ['sábado', 6],
  ['sabado', 6],
];
const WEEKDAY_NAMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const B = '(?<![\\p{L}\\p{N}])';
const E = '(?![\\p{L}\\p{N}])';
const TIME = '(?:\\s+(?:às?\\s+)?(\\d{1,2})(?:h(\\d{1,2})?|:(\\d{2}))(?![\\p{L}\\p{N}]))?';
const DAY = '(?:segunda|terça|terca|quarta|quinta|sexta|sábado|sabado|domingo)s?(?:-feiras?)?';
const DAYS_PLURAL = '(?:segundas|terças|tercas|quartas|quintas|sextas|sábados|sabados|domingos)(?:-feiras)?';
// "toda terça e quinta", "toda segunda, quarta e sexta"
const MORE = `(?:(?:\\s*,\\s*(?:e\\s+)?|\\s+e\\s+)(?:(?:toda|todo|às|as|aos)\\s+)?${DAY}${E})`;
const RULES = [
  ['month-day', `${B}todo\\s+dia\\s+(\\d{1,2})${E}`],
  ['day', `${B}(?:todos\\s+os\\s+dias|todo\\s+dia)${E}`],
  ['weekday', `${B}(?:dias\\s+[úu]teis|de\\s+segunda\\s+a\\s+sexta)${E}`],
  ['week-on', `${B}(?:toda|todo|todas\\s+as|todos\\s+os)\\s+(${DAY}${E}${MORE}*)`],
  ['week-on', `${B}(?:(?:às|aos)\\s+(${DAYS_PLURAL}${E}${MORE}*))`],
  ['week-on', `${B}(${DAYS_PLURAL}${E}${MORE}+)`],
  ['week', `${B}toda\\s+semana${E}`],
  ['month', `${B}todo\\s+m[êe]s${E}`],
  ['year', `${B}todo\\s+ano${E}`],
];

const lastDayOf = (year, month) => new Date(year, month + 1, 0).getDate();

// Primeira vez que o dia N do mês acontece a partir de hoje (dia 31 vira o último dia em meses curtos).
function nextMonthDay(today, n) {
  const base = pk(today);
  for (let step = 0; step < 2; step++) {
    const year = base.getFullYear();
    const month = base.getMonth() + step;
    const date = new Date(year, month, 1);
    date.setDate(Math.min(n, lastDayOf(date.getFullYear(), date.getMonth())));
    const key = dk(date);
    if (key >= today) return key;
  }
  return today;
}

function nextWeekday(today, weekday) {
  const date = pk(today);
  date.setDate(date.getDate() + ((weekday - date.getDay() + 7) % 7));
  return dk(date);
}

/**
 * Repetir escrevendo: "todo dia 5", "toda segunda", "dias úteis", "todo dia 8h"...
 * Devolve o título sem a expressão, a repetição, o primeiro dia e a hora (e a regra, com vários dias); ou null quando não há repetição.
 */
export function parseQuickRepeat(input, today) {
  const text = String(input);
  for (const [kind, pattern] of RULES) {
    const match = new RegExp(pattern + TIME, 'iu').exec(text);
    if (!match) continue;
    const timeAt = kind === 'month-day' || kind === 'week-on' ? 2 : 1;
    const hour = match[timeAt] == null ? null : Number(match[timeAt]);
    const minute = Number(match[timeAt + 1] || match[timeAt + 2] || 0);
    if (hour !== null && (hour > 23 || minute > 59)) return null;
    let repeat = kind;
    let date = today;
    let repeatRule = null;
    if (kind === 'month-day') {
      const n = Number(match[1]);
      if (n < 1 || n > 31) return null;
      repeat = 'month';
      date = nextMonthDay(today, n);
    } else if (kind === 'week-on') {
      const said = match[1].toLocaleLowerCase('pt-BR');
      const days = [...new Set(WEEKDAY_WORDS.filter(([name]) => said.includes(name)).map(([, day]) => day))];
      repeat = 'week';
      date = days.map((day) => nextWeekday(today, day)).sort()[0];
      // Mais de um dia: vira a repetição personalizada que o formulário da tarefa já usa.
      if (days.length > 1) repeatRule = normalizeRepeatRule({ kind: 'weeks', every: 1, days });
    } else if (kind === 'weekday') {
      const day = pk(today).getDay();
      date = day === 6 ? nextWeekday(today, 1) : day === 0 ? nextWeekday(today, 1) : today;
    }
    return {
      title: `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`.replace(/\s+/g, ' ').trim(),
      repeat,
      date,
      time: hour === null ? '' : `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      ...(repeatRule ? { repeatRule } : {}),
    };
  }
  return null;
}

const everyWeekday = (day) => `${day === 0 || day === 6 ? 'Todo' : 'Toda'} ${WEEKDAY_NAMES[day]}`;

// Texto do chip "↻": "Todo mês, dia 5", "Toda segunda", "Todo sábado", "Todo ano, 5 de março".
export function repeatLabel(repeat, dueDate = '') {
  if (!repeat || repeat === 'none') return '';
  if (!dueDate || !['week', 'month', 'year'].includes(repeat)) return REPEATS[repeat] || '';
  const date = pk(dueDate);
  if (repeat === 'week') return everyWeekday(date.getDay());
  if (repeat === 'month') return `Todo mês, dia ${date.getDate()}`;
  return `Todo ano, ${date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}`;
}

// Repetição personalizada. Fica junto da tarefa (task.repeatRule) e a coluna do banco guarda só a base
// mais próxima (dia, semana ou mês), para quem abrir uma versão antiga do app continuar vendo a repetição.
//   { kind: 'days', every: 3 }                   a cada 3 dias
//   { kind: 'weeks', every: 2, days: [1, 3] }    a cada 2 semanas, na segunda e na quarta
//   { kind: 'months', every: 2 }                 a cada 2 meses, no mesmo dia
//   { kind: 'months', every: 1, day: 31 }        todo dia 31 (ou o último dia, nos meses curtos)
//   { kind: 'weeks', every: 1, days: [1] }       toda segunda, mesmo que desta vez caia em outro dia
//   { kind: 'after', days: 3 }                   3 dias depois de concluída
export const REPEAT_UNITS = {
  days: 'dias',
  weeks: 'semanas',
  months: 'meses',
  after: 'dias depois de concluída',
};
const RULE_LIMITS = { days: 365, weeks: 52, months: 24, after: 365 };
const SHORT_WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export function normalizeRepeatRule(rule) {
  if (!rule || typeof rule !== 'object' || Array.isArray(rule)) return null;
  const kind = Object.hasOwn(RULE_LIMITS, rule.kind) ? rule.kind : null;
  if (!kind) return null;
  const amount = Number(kind === 'after' ? rule.days : rule.every);
  if (!Number.isInteger(amount) || amount < 1 || amount > RULE_LIMITS[kind]) return null;
  if (kind === 'after') return { kind, days: amount };
  if (kind === 'weeks') {
    const days = [
      ...new Set((Array.isArray(rule.days) ? rule.days : []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)),
    ].sort((a, b) => a - b);
    return { kind, every: amount, ...(days.length ? { days } : {}) };
  }
  const day = kind === 'months' && Number.isInteger(rule.day) && rule.day >= 1 && rule.day <= 31 ? rule.day : 0;
  return { kind, every: amount, ...(day ? { day } : {}) };
}

// Base que vai para a coluna repeat_rule (que só aceita os valores antigos).
export function baseRepeatOf(rule) {
  const normalized = normalizeRepeatRule(rule);
  if (!normalized) return null;
  return normalized.kind === 'weeks' ? 'week' : normalized.kind === 'months' ? 'month' : 'day';
}

// Uma regra simples demais para ser personalizada volta a ser a repetição comum ("a cada 1 dia" = todo dia).
export function simplifyRepeatRule(rule) {
  const normalized = normalizeRepeatRule(rule);
  if (!normalized) return null;
  if (normalized.kind === 'days' && normalized.every === 1) return null;
  if (normalized.kind === 'months' && normalized.every === 1 && !normalized.day) return null;
  if (normalized.kind === 'weeks' && normalized.every === 1 && (normalized.days || []).length <= 1) return null;
  return normalized;
}

const addDaysKey = (key, days) => {
  const date = pk(key);
  date.setDate(date.getDate() + days);
  return dk(date);
};

// Próximo prazo de uma tarefa com regra personalizada. doneDay é o dia em que ela foi concluída.
export function nextDueByRule(dueDate, rule, doneDay = dueDate) {
  const normalized = normalizeRepeatRule(rule);
  if (!normalized) return nextDue(dueDate, 'day');
  if (normalized.kind === 'after') return addDaysKey(doneDay || dueDate, normalized.days);
  if (normalized.kind === 'days') return addDaysKey(dueDate, normalized.every);
  if (normalized.kind === 'months') {
    const date = pk(dueDate);
    const day = normalized.day || date.getDate();
    const inMonth = (step) => {
      const month = new Date(date.getFullYear(), date.getMonth() + step, 1);
      month.setDate(Math.min(day, lastDayOf(month.getFullYear(), month.getMonth())));
      return dk(month);
    };
    // Adiada para o começo do mês seguinte, a próxima ainda é deste mês.
    return normalized.every === 1 && inMonth(0) > dueDate ? inMonth(0) : inMonth(normalized.every);
  }
  const base = pk(dueDate);
  const days = normalized.days?.length ? normalized.days : [base.getDay()];
  // Semanas contadas a partir do domingo da semana do prazo atual.
  const anchor = new Date(base.getFullYear(), base.getMonth(), base.getDate() - base.getDay());
  const cursor = new Date(base);
  for (let step = 0; step < 7 * (normalized.every + 1) + 7; step++) {
    cursor.setDate(cursor.getDate() + 1);
    const week = Math.round((cursor - anchor) / 86400000 / 7 - cursor.getDay() / 7);
    if (week % normalized.every === 0 && days.includes(cursor.getDay())) return dk(cursor);
  }
  return addDaysKey(dueDate, 7 * normalized.every);
}

// Próximo prazo de qualquer tarefa repetida, com ou sem regra personalizada.
function nextDueOf(task, doneDay) {
  if (task.repeatRule) return nextDueByRule(task.dueDate, task.repeatRule, doneDay);
  return nextDue(task.dueDate, task.repeat);
}

// Prazo e regra da próxima tarefa, nunca no passado. Dias 29 a 31 ficam na regra: sem isso, "todo dia 31"
// viraria dia 28 em fevereiro e não voltaria mais.
export function nextRepeat(task, todayKey) {
  const day = Number(task.dueDate.slice(8, 10));
  const rule = normalizeRepeatRule(task.repeatRule);
  const monthly = rule ? rule.kind === 'months' : task.repeat === 'month';
  const repeatRule =
    monthly && (rule?.day || day) >= 29 ? { every: 1, ...rule, kind: 'months', day: rule?.day || day } : rule;
  let dueDate = task.dueDate;
  let attempts = 0;
  do dueDate = nextDueOf({ ...task, repeatRule, dueDate }, todayKey);
  while (dueDate < todayKey && attempts++ < 800);
  return { dueDate, ...(repeatRule ? { repeatRule } : {}) };
}

export function repeatRuleLabel(rule) {
  const normalized = normalizeRepeatRule(rule);
  if (!normalized) return '';
  if (normalized.kind === 'after')
    return `${normalized.days} ${normalized.days === 1 ? 'dia' : 'dias'} depois de feita`;
  if (normalized.kind === 'days') return `A cada ${normalized.every} dias`;
  if (normalized.kind === 'months')
    return normalized.every === 1
      ? `Todo mês${normalized.day ? `, dia ${normalized.day}` : ''}`
      : `A cada ${normalized.every} meses`;
  const days = (normalized.days || []).map((day) => SHORT_WEEKDAYS[day]);
  const which = days.length
    ? `, ${days.length > 1 ? `${days.slice(0, -1).join(', ')} e ${days.at(-1)}` : days[0]}`
    : '';
  return `${normalized.every === 1 ? 'Toda semana' : `A cada ${normalized.every} semanas`}${which}`;
}

const isSingleWeekday = (rule) => rule?.kind === 'weeks' && rule.every === 1 && rule.days?.length === 1;

/** Texto da repetição de uma tarefa: "Toda segunda", "Todo mês, dia 5", "A cada 2 semanas, seg e qua". */
export function repeatText({ repeat, repeatRule, dueDate }) {
  const rule = normalizeRepeatRule(repeatRule);
  if (!rule) return repeatLabel(repeat, dueDate);
  return isSingleWeekday(rule) ? everyWeekday(rule.days[0]) : repeatRuleLabel(rule);
}

/** Prende a repetição ao dia de agora. A tarefa pode mudar de dia uma vez sem levar as próximas junto. */
export function holdRepeat(task) {
  if (task.repeatRule || !task.dueDate) return;
  const date = pk(task.dueDate);
  if (task.repeat === 'week') task.repeatRule = { kind: 'weeks', every: 1, days: [date.getDay()] };
  if (task.repeat === 'month') task.repeatRule = { kind: 'months', every: 1, day: date.getDate() };
}

/** De volta ao dia de sempre, a repetição simples já diz tudo. */
export function releaseRepeat(task) {
  const rule = normalizeRepeatRule(task.repeatRule);
  const date = pk(task.dueDate);
  const isUsual = isSingleWeekday(rule)
    ? rule.days[0] === date.getDay()
    : rule?.kind === 'months' && rule.every === 1 && (rule.day || date.getDate()) === date.getDate();
  if (isUsual) delete task.repeatRule;
}
