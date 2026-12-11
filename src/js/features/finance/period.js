// Finanças: o mês pode começar no dia do salário. O mês leva o nome de quando começa:
// com início no dia 5, "dezembro" vai de 5 de dezembro a 4 de janeiro. Dia 1 é o mês do calendário.
import { pad, shiftMonth } from '../../utils/dates.js';

export function normalizeFinanceMonthStartDay(value) {
  const day = Number(value);
  return Number.isInteger(day) && day >= 1 && day <= 31 ? day : 1;
}

const daysIn = (ym) => new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0).getDate();

// Dia em que o mês começa naquele mês do calendário (dia 31 vira o último dia em meses curtos).
const startIn = (ym, startDay) => Math.min(normalizeFinanceMonthStartDay(startDay), daysIn(ym));

/** Mês financeiro (AAAA-MM) de uma data AAAA-MM-DD. */
export function financeMonthOf(date, startDay = 1) {
  const value = String(date || '');
  const ym = value.slice(0, 7);
  if (value.length < 10 || normalizeFinanceMonthStartDay(startDay) === 1) return ym;
  return Number(value.slice(8, 10)) >= startIn(ym, startDay) ? ym : shiftMonth(ym, -1);
}

export const inFinanceMonth = (date, month, startDay = 1) => financeMonthOf(date, startDay) === month;

/** Primeiro e último dia do mês financeiro, em AAAA-MM-DD. */
export function financeMonthRange(month, startDay = 1) {
  const next = shiftMonth(month, 1);
  const from = `${month}-${pad(startIn(month, startDay))}`;
  const nextStart = startIn(next, startDay);
  const to = nextStart === 1 ? `${month}-${pad(daysIn(month))}` : `${next}-${pad(nextStart - 1)}`;
  return { from, to };
}

const dayNumber = (iso) =>
  Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 864e5;

/** Quantos dias tem o mês financeiro e quantos faltam a partir de uma data (contando ela). */
export function financeMonthDays(month, startDay = 1, asOfDate = '') {
  const { from, to } = financeMonthRange(month, startDay);
  const total = dayNumber(to) - dayNumber(from) + 1;
  const left = asOfDate && asOfDate >= from && asOfDate <= to ? dayNumber(to) - dayNumber(asOfDate) + 1 : 0;
  return { total, left };
}
