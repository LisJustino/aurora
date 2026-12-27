import { addDays, isDay, pad, pk, shiftMonth } from '../../utils/dates.js';

const DAYS = {
  domingo: 0,
  segunda: 1,
  'segunda-feira': 1,
  terca: 2,
  'terca-feira': 2,
  quarta: 3,
  'quarta-feira': 3,
  quinta: 4,
  'quinta-feira': 4,
  sexta: 5,
  'sexta-feira': 5,
  sabado: 6,
};

const MONTHS = 'janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro'.split('|');
const NEAR =
  '(?:hoje|amanhã|amanha|domingo|sábado|sabado|(?:segunda|terça|terca|quarta|quinta|sexta)(?:-feira)?)(?![\\p{L}\\p{N}])';
// "dia 30", "sexta, dia 30", "dia 5 de março", "dia 5 do mês que vem". O número manda; o dia da semana só acompanha.
const MONTH_DAY = new RegExp(
  `(?<![\\p{L}\\p{N}#_-])(?:${NEAR}\\s*,?\\s*)?(?:n[oa]\\s+)?dia\\s+(\\d{1,2})[º°]?(?![\\p{L}\\p{N}:/-]|[.,]\\d|\\s*reais)` +
    `(?:\\s+de\\s+(${MONTHS.join('|')}|marco)(?![\\p{L}])|\\s+(do\\s+(?:m[êe]s\\s+que\\s+vem|pr[óo]ximo\\s+m[êe]s))(?![\\p{L}]))?` +
    `(?:\\s*,?\\s*${NEAR})?(?:\\s+(?:às?\\s+)?(\\d{1,2})(?:h(\\d{2})?|:(\\d{2}))(?![\\p{L}\\p{N}]))?`,
  'iu',
);
const MONTHS_TO_TRY = 12 * 8;

/** A próxima vez que o dia existe: "dia 31" em fevereiro é 31 de março. */
function nextMonthDay(day, today, { month = 0, isNextMonth = false } = {}) {
  const start = shiftMonth(today.slice(0, 7), isNextMonth ? 1 : 0);
  for (let step = 0; step < MONTHS_TO_TRY; step++) {
    const candidate = `${shiftMonth(start, step)}-${pad(day)}`;
    if (month && Number(candidate.slice(5, 7)) !== month) continue;
    if (isDay(candidate) && candidate >= today) return candidate;
  }
  return '';
}

function readMonthDay(text, today) {
  const match = MONTH_DAY.exec(text);
  if (!match) return null;
  const [said, day, monthName, nextMonth, hour, shortMinute, longMinute] = match;
  const minute = Number(shortMinute || longMinute || 0);
  if (Number(hour || 0) > 23 || minute > 59) return null;
  const month = monthName ? MONTHS.indexOf(monthName.toLowerCase().replace('marco', 'março')) + 1 : 0;
  const date = nextMonthDay(Number(day), today, { month, isNextMonth: Boolean(nextMonth) });
  if (!date) return null;
  return {
    title: `${text.slice(0, match.index)} ${text.slice(match.index + said.length)}`.replace(/\s+/g, ' ').trim(),
    date,
    time: hour ? `${pad(hour)}:${pad(minute)}` : '',
    recognized: true,
  };
}

export function parseQuickDate(input, today) {
  // "dia 10/01" é a data com o mês, e o "dia" não faz parte do nome.
  const text = String(input).replace(/(?<![\p{L}\p{N}])dia\s+(?=\d{1,2}\/\d{1,2}(?!\d))/giu, '');
  const monthDay = readMonthDay(text, today);
  if (monthDay) return monthDay;
  const expression =
    /(?<![\p{L}\p{N}#_-])(hoje|amanhã|amanha|próxima\s+semana|domingo|segunda(?:-feira)?|terça(?:-feira)?|terca(?:-feira)?|quarta(?:-feira)?|quinta(?:-feira)?|sexta(?:-feira)?|sábado|sabado|\d{1,2}[/-]\d{1,2}(?:[/-]\d{4})?)(?![\p{L}\p{N}_/-])(?:\s+(?:às?\s+)?(\d{1,2})(?:h(\d{1,2})?|:(\d{2}))(?![\p{L}\p{N}]))?/giu;
  const matches = [...text.matchAll(expression)];
  if (!matches.length) return { title: text.trim(), date: today, time: '', recognized: false };
  if (matches.length > 1)
    return {
      title: text.trim(),
      date: today,
      time: '',
      recognized: false,
      error: 'Use apenas uma data na captura rápida.',
    };
  const match = matches[0];
  const hour = match[2] == null ? null : Number(match[2]);
  const minute = Number(match[3] || match[4] || 0);
  if (hour !== null && (hour > 23 || minute > 59)) {
    return {
      title: text.trim(),
      date: today,
      time: '',
      recognized: false,
      error: 'Informe um horário válido, como 14h ou 14h30.',
    };
  }
  const explicitDate = /^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?$/.exec(match[1]);
  let date;
  if (explicitDate) {
    const hasYear = Boolean(explicitDate[3]);
    const day = Number(explicitDate[1]);
    const month = Number(explicitDate[2]);
    const build = (year) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const firstYear = Number(explicitDate[3] || today.slice(0, 4));
    const invalid = {
      title: text.trim(),
      date: today,
      time: '',
      recognized: false,
      error: 'Informe uma data válida, como 20/11 ou 20/11/2026.',
    };
    if (hasYear) {
      date = build(firstYear);
      if (!isDay(date)) return invalid;
    } else {
      // Sem ano, vale a próxima vez que a data existe e ainda não passou
      // (20/11 em dezembro é do ano que vem; 29/02 procura o próximo bissexto).
      date = '';
      for (let year = firstYear; year <= firstYear + 4; year++) {
        const candidate = build(year);
        if (isDay(candidate) && candidate >= today) {
          date = candidate;
          break;
        }
      }
      if (!date) return invalid;
    }
  } else {
    const day = match[1]
      .toLocaleLowerCase('pt-BR')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    // “Próxima semana” é a próxima segunda, não daqui a sete dias.
    const nextMonday = (8 - pk(today).getDay()) % 7 || 7;
    const offset =
      day === 'hoje'
        ? 0
        : day === 'amanha'
          ? 1
          : day === 'proxima semana'
            ? nextMonday
            : (DAYS[day] - pk(today).getDay() + 7) % 7;
    date = addDays(today, offset);
  }
  const time = hour === null ? '' : `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  return {
    title: `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`.replace(/\s+/g, ' ').trim(),
    date,
    time,
    recognized: true,
  };
}
