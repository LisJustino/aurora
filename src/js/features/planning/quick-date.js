import { addDays, isDay, pk } from '../../utils/dates.js';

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

export function parseQuickDate(input, today) {
  const text = String(input);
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
