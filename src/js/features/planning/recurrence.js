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
const RULES = [
  ['month-day', `${B}todo\\s+dia\\s+(\\d{1,2})${E}`],
  ['day', `${B}(?:todos\\s+os\\s+dias|todo\\s+dia)${E}`],
  ['weekday', `${B}(?:dias\\s+[úu]teis|de\\s+segunda\\s+a\\s+sexta)${E}`],
  [
    'week-on',
    `${B}(?:toda|todo|todas\\s+as|todos\\s+os)\\s+(segunda|terça|terca|quarta|quinta|sexta|sábado|sabado|domingo)s?(?:-feiras?)?${E}`,
  ],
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
 * Devolve o título sem a expressão, a repetição, o primeiro dia e a hora; ou null quando não há repetição.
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
    if (kind === 'month-day') {
      const n = Number(match[1]);
      if (n < 1 || n > 31) return null;
      repeat = 'month';
      date = nextMonthDay(today, n);
    } else if (kind === 'week-on') {
      const word = match[1].toLocaleLowerCase('pt-BR');
      repeat = 'week';
      date = nextWeekday(today, WEEKDAY_WORDS.find(([name]) => name === word)[1]);
    } else if (kind === 'weekday') {
      const day = pk(today).getDay();
      date = day === 6 ? nextWeekday(today, 1) : day === 0 ? nextWeekday(today, 1) : today;
    }
    return {
      title: `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`.replace(/\s+/g, ' ').trim(),
      repeat,
      date,
      time: hour === null ? '' : `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    };
  }
  return null;
}

// Texto do chip "↻": "Todo mês, dia 5", "Toda segunda", "Todo sábado", "Todo ano, 5 de março".
export function repeatLabel(repeat, dueDate = '') {
  if (!repeat || repeat === 'none') return '';
  if (!dueDate || !['week', 'month', 'year'].includes(repeat)) return REPEATS[repeat] || '';
  const date = pk(dueDate);
  if (repeat === 'week') {
    const day = date.getDay();
    return `${day === 0 || day === 6 ? 'Todo' : 'Toda'} ${WEEKDAY_NAMES[day]}`;
  }
  if (repeat === 'month') return `Todo mês, dia ${date.getDate()}`;
  return `Todo ano, ${date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}`;
}
