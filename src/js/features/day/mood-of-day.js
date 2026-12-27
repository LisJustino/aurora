// @ts-check
// A hora do dia, a frase que recebe a pessoa e a de quando tudo acabou.
import { hourLabel } from './labels.js';

/** @typedef {import('./describe.js').DayItem} DayItem */
/** @typedef {'manha' | 'tarde' | 'fim' | 'noite'} DayPart */

const DAWN_ENDS = 5;
const ALMOST_THERE = 3;
/** Quem começa em menos tempo que isso é a próxima coisa: não cabe outra antes. */
const SOON = 0.5;
const PAID = new Set(['bill', 'invoice']);

const hourOf = (now) => now.getHours() + now.getMinutes() / 60;

/** @param {Date} now @returns {DayPart} */
export function dayPart(now) {
  const hour = now.getHours();
  if (hour < DAWN_ENDS || hour >= 19) return 'noite';
  if (hour < 12) return 'manha';
  return hour < 17 ? 'tarde' : 'fim';
}

const isDawn = (now) => now.getHours() < DAWN_ENDS;

function hail(now) {
  const hour = now.getHours();
  if (hour < DAWN_ENDS || hour >= 18) return 'Boa noite';
  return hour < 12 ? 'Bom dia' : 'Boa tarde';
}

const withName = (text, name) => `${text}${name ? `, ${name}` : ''}.`;
const atHour = (hour) => `${Math.floor(hour) === 1 ? 'À' : 'Às'} ${hourLabel(hour)}`;
const beforeHour = (hour) => `antes d${Math.floor(hour) === 1 ? 'a' : 'as'} ${hourLabel(hour)}`;
const comesAt = (item) => `${atHour(item.hour)} tem ${item.title}.`;

/**
 * A frase embaixo do título de Hoje. Nunca diz que pode esperar o que vence hoje.
 * @param {DayItem[]} items @param {Date} now @param {string} [name]
 * @param {{ isStarting?: boolean }} [options] `isStarting` quando a tela já mostra por onde começar
 */
export function greeting(items, now, name = '', { isStarting = false } = {}) {
  const pending = items.filter((item) => !item.done);
  const hello = withName(hail(now), name);
  if (!pending.length && isStarting) return `${hello} O seu dia começa por aqui.`;
  if (!pending.length) return `${hello} Escreva aqui embaixo o que precisa fazer.`;
  if (isDawn(now)) return `${hello} O dia ainda nem começou.`;

  const hour = hourOf(now);
  const [timed] = pending
    .filter((item) => !item.late && item.hour !== null && item.hour > hour)
    .sort((a, b) => Number(a.hour) - Number(b.hour));
  const part = dayPart(now);
  if (part === 'noite') {
    if (timed) return `${hello} ${comesAt(timed)}`;
    const bill = pending.find(({ kind }) => PAID.has(kind));
    if (bill) return `${hello} ${bill.title} ainda vence hoje.`;
    if (pending.some(({ kind }) => kind === 'pill')) return `${hello} Falta pouco para fechar o dia.`;
    return `${hello} O que sobrar pode esperar até amanhã.`;
  }
  if (part === 'fim') {
    const ending = withName('O dia está acabando', name);
    if (timed) return `${ending} ${comesAt(timed)}`;
    return `${ending} ${pending.length > ALMOST_THERE ? 'Que tal só mais uma?' : 'Falta pouco.'}`;
  }
  if (!timed) return `${hello} Nada mais tem hora marcada hoje.`;
  const isNext = pending[0] === timed || Number(timed.hour) - hour < SOON;
  return `${hello} ${isNext ? comesAt(timed) : `Dá para resolver uma coisa ${beforeHour(timed.hour)}.`}`;
}

/**
 * A frase do dia resolvido.
 * @param {Date} now @param {string} [name] @param {DayItem[]} [tomorrow] o que já está marcado para amanhã
 */
export function farewell(now, name = '', tomorrow = []) {
  const part = dayPart(now);
  if (part === 'manha') return `${withName('Ainda é cedo', name)} O resto do dia é seu.`;
  if (part === 'tarde') return `${withName('A tarde ficou livre', name)} Aproveite.`;
  if (part === 'fim') return `${withName('Tudo pronto por hoje', name)} A noite é sua.`;
  const hours = tomorrow.flatMap(({ hour }) => (hour === null ? [] : [hour]));
  const first = hours.length && !isDawn(now) ? Math.min(...hours) : null;
  return `${withName('Pode descansar', name)}${first === null ? '' : ` Amanhã começa ${atHour(first).toLowerCase()}.`}`;
}
