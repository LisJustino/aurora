// @ts-check
// Textos curtos do dia: quando é, quanto falta e o que cada botão faz.
import { dayDiff, MESES_L, pk, shortDate } from '../../utils/dates.js';
import { brl } from '../../utils/currency.js';

/** @typedef {import('./describe.js').DayItem} DayItem */

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const MOMENTS = { manha: 'manhã', tarde: 'tarde', noite: 'noite' };
const NA = new Set(['segunda', 'terça', 'quarta', 'quinta', 'sexta']);
const SINGULAR = { copos: 'copo', páginas: 'página', minutos: 'minuto', vezes: 'vez', capítulos: 'capítulo' };

export const capitalize = (text) => text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1);
export const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const unitOf = (unit) => SINGULAR[unit] || unit;
const number = (value) => value.toLocaleString('pt-BR');

/** "2.000 ml" ou "10 páginas". @param {number} value @param {string} unit */
export const quantity = (value, unit) => `${number(value)} ${unit}`;

/** "1.250 de 2.000 ml". @param {{ done: number, total: number, unit: string }} amount */
export const amountLabel = ({ done, total, unit }) => `${number(done)} de ${quantity(total, unit)}`;

/** "a", "a e b", "a, b e c". */
export const joinWords = (words) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} e ${words[words.length - 1]}`;

export const weekdayName = (day) => WEEKDAYS[pk(day).getDay()];

/** 14.5 vira "14h30". */
export function hourLabel(hour) {
  const whole = Math.floor(hour);
  const minutes = Math.round((hour - whole) * 60);
  return `${whole}h${minutes ? String(minutes).padStart(2, '0') : ''}`;
}

/** 90 vira "1h30" e 45 vira "45 min". */
export const durationLabel = (minutes) => (minutes < 60 ? `${minutes} min` : hourLabel(minutes / 60));

/** "ontem", "amanhã", "sexta" ou "14 jan". */
export function relativeDay(day, today) {
  const distance = dayDiff(day, today);
  if (distance === 0) return 'hoje';
  if (distance === -1) return 'ontem';
  if (distance === 1) return 'amanhã';
  return Math.abs(distance) < 7 ? WEEKDAYS[pk(day).getDay()] : shortDate(day);
}

/** "ontem", "na sexta" ou "em 14 jan". */
export function onDay(day, today) {
  const when = relativeDay(day, today);
  const link = NA.has(when) ? 'na ' : WEEKDAYS.includes(when) ? 'no ' : /^\d/.test(when) ? 'em ' : '';
  return link + when;
}

/** "Feito ontem", "Feito na sexta" ou "Feito em 14 jan". */
export const doneLabel = (day, today) => `Feito ${onDay(day, today)}`;

/** "Terça, 22 de dezembro". */
export function fullDay(day) {
  const date = pk(day);
  return `${capitalize(WEEKDAYS[date.getDay()])}, ${date.getDate()} de ${MESES_L[date.getMonth()]}`;
}

/** Coluna da esquerda do caminho. `empty` é o texto de quem não tem hora. */
export function whenLabel(item, today, empty = 'hoje') {
  if (item.late) return relativeDay(item.day, today);
  if (item.hour !== null) return hourLabel(item.hour);
  return MOMENTS[item.moment] || empty;
}

/** "Hoje, 14h", "Amanhã, tarde" ou "Sem data". */
export function dayAndTime({ day, hour, moment }, today) {
  if (!day) return 'Sem data';
  const time = hour === null ? MOMENTS[moment] : hourLabel(hour);
  return [capitalize(relativeDay(day, today)), time].filter(Boolean).join(', ');
}

/** "14 de janeiro". */
export const dateLabel = (day) => fullDay(day).split(', ')[1];

export const momentLabel = (moment) => capitalize(MOMENTS[moment] || '');

const rhythmLabel = ({ streak, lastDays }) => {
  if (streak > 6) return `${streak} dias seguidos`;
  return lastDays ? `${lastDays} dos últimos 7 dias` : '';
};

/** Linha de apoio: valor, quantidade, passos ou ritmo. */
export function noteOf(item) {
  if (item.note) return item.note;
  if (item.kind === 'review') return 'Três passos curtos';
  if (item.cents) return item.kind === 'income' ? `Entra ${brl(item.cents)}` : brl(item.cents);
  if (item.amount) return amountLabel(item.amount);
  if (item.steps?.length)
    return `${item.steps.filter((step) => step.done).length} de ${plural(item.steps.length, 'passo', 'passos')}`;
  if (item.rhythm) return rhythmLabel(item.rhythm);
  return item.endHour ? `Até as ${hourLabel(item.endHour)}` : '';
}

export const priorityLabel = (item) => (item.done ? '' : ['', 'Importante', 'Principal do dia'][item.priority]);

export const lateLabel = (item) => (item.kind === 'income' ? 'Ainda não caiu' : 'Atrasada');

/** O botão diz o que aconteceu de verdade. */
export function doLabel(item) {
  if (item.amount?.step) return `Mais ${quantity(item.amount.step, item.amount.unit)}`;
  if (item.amount)
    return `Mais ${/ina$|vez$/.test(unitOf(item.amount.unit)) ? 'uma' : 'um'} ${unitOf(item.amount.unit)}`;
  if (item.kind === 'bill' || item.kind === 'invoice') return 'Paguei';
  if (item.kind === 'income') return 'Caiu';
  if (item.kind === 'pill') return 'Tomei';
  if (item.kind === 'review') return 'Começar';
  return item.steps?.length ? 'Tudo feito' : 'Feito';
}

export const laterLabel = (item) =>
  item.kind === 'habit' ? 'Pular hoje' : item.kind === 'income' ? 'Ainda não' : 'Amanhã';

/** Aviso depois de marcar. @param {any} item @param {number} [left] quanto ainda falta hoje, para animar no fim */
export function doneMessage(item, left = 0) {
  if (item.kind === 'income') return `${item.title} na conta`;
  return item.kind === 'bill' || item.kind === 'invoice'
    ? `${item.title} paga`
    : `Resolvida${left === 1 ? '. Só falta mais uma' : left === 2 || left === 3 ? '. Está quase' : ''}`;
}

const moneyWord = ({ kind, happened }) =>
  kind === 'income' ? (happened ? 'Entrou' : 'Entra') : happened ? 'Gasto de' : 'Conta de';

/** Prévia do que foi escrito, em pedaços curtos. `card` é o nome do cartão que recebe a compra parcelada. */
export function entryChips(entry, today, repeatText = '', card = '') {
  if (!entry) return [];
  const [hour, minute] = entry.time.split(':').map(Number);
  return [
    capitalize(relativeDay(entry.day, today)),
    entry.time ? hourLabel(hour + minute / 60) : capitalize(MOMENTS[entry.moment] || ''),
    entry.cents > 0 && `${moneyWord(card ? { ...entry, happened: true } : entry)} ${brl(entry.cents)}`,
    entry.times && `${entry.times}x de ${brl(Math.floor(entry.cents / entry.times))}`,
    card,
    repeatText,
    entry.important && 'Importante',
  ].filter(Boolean);
}
