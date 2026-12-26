// @ts-check
// Cartões: a fatura de cada mês, o limite e o pagamento.
import { addMonths, pk, shiftMonth } from '../../utils/dates.js';
import { newId } from '../../utils/ids.js';
import { accountBalance, cardInfo, cardInvoice, cardStatements, isCreditAccount, isPaid } from './calculations.js';
import { futureLimitByMonth } from './insights.js';

const HELPERS = { shiftMonth, parseDate: pk };
export const MOST_INSTALLMENTS = 60;

export const cardsOf = ({ accounts }) => accounts.filter(isCreditAccount);

export const cardStatus = (finance, card, today) =>
  cardInfo(finance, card, today, { ...HELPERS, accountBalance: (account) => accountBalance(account, finance.tx) });

export const invoiceOf = (finance, card, month) => cardInvoice(finance, card, month, HELPERS);

/** O mês da fatura que vence primeiro. Sem nada a pagar, o da que está aberta. */
export const dueMonth = (finance, card, today) =>
  cardStatements(finance, card, today, HELPERS).payable.find(({ dueDate }) => dueDate)?.month ??
  cardStatus(finance, card, today).ym;

/** O que já está nas próximas faturas, sem a que está aberta. */
export const laterInvoices = (finance, card, today) =>
  futureLimitByMonth(finance, card, today, HELPERS)
    .slice(1)
    .filter(({ cents }) => cents > 0);

/** Quanto já foi combinado em parcelas da fatura e ainda não foi pago. */
const scheduledCents = (finance, card) =>
  finance.tx
    .filter((tx) => tx.invoiceInstallment && tx.toAccountId === card.id && !isPaid(tx))
    .reduce((sum, tx) => sum + tx.cents - (tx.interestCents || 0), 0);

export const owedCents = (finance, card, today) =>
  Math.max(0, cardStatus(finance, card, today).used - scheduledCents(finance, card));

/**
 * @param {any} account
 * @param {{ cardId: string, fromId: string, cents: number }} payment
 * @param {{ today: string, now: Date }} context
 */
export function payInvoice({ finance }, { cardId, fromId, cents }, { today, now }) {
  finance.tx.push({
    id: newId(),
    type: 'tr',
    accountId: fromId,
    toAccountId: cardId,
    cents,
    category: 'Transferência',
    desc: 'Pagamento da fatura',
    date: today,
    paid: true,
    createdAt: now.getTime(),
  });
}

/**
 * Parcela a fatura com o banco: cada parcela vence num mês e sai da conta quando for marcada como paga.
 * @param {any} account
 * @param {{ cardId: string, fromId: string, cents: number, times: number, installmentCents: number, firstDay: string }} plan
 * @param {{ now: Date }} context
 */
export function splitInvoice({ finance }, { cardId, fromId, cents, times, installmentCents, firstDay }, { now }) {
  const groupId = newId();
  const principal = Math.floor(cents / times);
  for (let index = 0; index < times; index++) {
    const own = principal + (index === 0 ? cents % times : 0);
    const total = Math.max(own, installmentCents);
    finance.tx.push({
      id: newId(),
      type: 'tr',
      accountId: fromId,
      toAccountId: cardId,
      cents: total,
      interestCents: total - own,
      category: 'Transferência',
      desc: `Fatura parcelada (${index + 1}/${times})`,
      date: addMonths(firstDay, index),
      paid: false,
      invoiceInstallment: true,
      groupId,
      createdAt: now.getTime() + index,
    });
  }
}
