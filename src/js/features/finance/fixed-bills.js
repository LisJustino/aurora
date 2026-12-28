// @ts-check
// Contas e entradas que se repetem todo mês. Os próximos meses já ficam lançados, para aparecerem no dia certo.
import { pad, shiftMonth } from '../../utils/dates.js';
import { newId } from '../../utils/ids.js';
import { isCreditAccount, isPaid } from './calculations.js';

const MONTHS_AHEAD = 3;
const MONTHS_AT_ONCE = 60;

const lastDayOf = (month) => new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
const dateIn = (month, { day }) => `${month}-${pad(Math.min(day, lastDayOf(month)))}`;

/**
 * Dois aparelhos podem ter lançado o mesmo mês. Fica um só, e o já pago tem preferência.
 * @returns {number} quantos saíram
 */
export function dropRepeatedBills(finance) {
  const keyOf = (tx) => `${tx.recId}:${tx.date}`;
  const kept = new Map();
  for (const tx of finance.tx.filter(({ recId }) => recId)) {
    const other = kept.get(keyOf(tx));
    if (!other || (isPaid(tx) && !isPaid(other))) kept.set(keyOf(tx), tx);
  }
  const before = finance.tx.length;
  finance.tx = finance.tx.filter((tx) => !tx.recId || kept.get(keyOf(tx)) === tx);
  return before - finance.tx.length;
}

/**
 * Lança o que falta de cada conta fixa até três meses à frente.
 * @param {any} finance
 * @param {{ today: string, now: Date }} context
 * @returns {number} quantos meses foram abertos
 */
export function openNextMonths(finance, { today, now }) {
  const limit = shiftMonth(today.slice(0, 7), MONTHS_AHEAD);
  let opened = 0;
  for (const fixed of finance.recurring || []) {
    const account = finance.accounts.find(({ id }) => id === fixed.accountId);
    if (!account || fixed.paused) continue;
    const last = fixed.endYM && fixed.endYM < limit ? fixed.endYM : limit;
    let month = fixed.lastYM ? shiftMonth(fixed.lastYM, 1) : fixed.startYM;
    for (let count = 0; month <= last && count < MONTHS_AT_ONCE; count++) {
      const date = dateIn(month, fixed);
      const onCard = isCreditAccount(account);
      const paid = onCard || (month === fixed.startYM && fixed.firstPaid === true);
      if (!finance.tx.some((tx) => tx.recId === fixed.id && tx.date === date))
        finance.tx.push({
          id: newId(),
          type: fixed.type,
          accountId: fixed.accountId,
          category: fixed.category,
          desc: fixed.desc,
          cents: fixed.cents,
          date,
          paid,
          ...(paid && !onCard ? { settledDate: date } : {}),
          createdAt: now.getTime() + opened,
          recId: fixed.id,
          ...(fixed.important ? { important: true } : {}),
        });
      fixed.lastYM = month;
      month = shiftMonth(month, 1);
      opened += 1;
    }
  }
  return opened;
}

/**
 * As contas fixas de um mês que ainda não foi lançado, só para mostrar. Quando o mês se aproxima, `openNextMonths` as
 * lança de verdade.
 * @param {any} finance
 * @param {string} month `AAAA-MM`
 */
export const expectedBills = (finance, month) =>
  (finance.recurring || [])
    .filter(
      ({ paused, startYM, endYM, lastYM = '' }) =>
        !paused && month > lastYM && month >= startYM && (!endYM || month <= endYM),
    )
    .map((fixed) => ({
      ...fixed,
      id: `${fixed.id}:${month}`,
      recId: fixed.id,
      date: dateIn(month, fixed),
      paid: false,
    }));
