import { addDays, pad } from '../../utils/dates.js';
import {
  cardInvoice,
  cardStatements,
  invoiceDueDate,
  invoiceMonth,
  isCreditAccount,
  isPaid,
  netAccountBalance,
} from './calculations.js';
import { expectedBills } from './fixed-bills.js';

export const FORECAST_HORIZONS = Object.freeze([30, 60, 90]);

function defaultShiftMonth(ym, offset) {
  const [year, month] = ym.split('-').map(Number);
  const date = new Date(year, month - 1 + offset, 1);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

function defaultParseDate(day) {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date);
}

/**
 * @typedef {object} Scene o que a previsão enxerga
 * @property {any[]} accounts
 * @property {any[]} transactions
 * @property {any[]} recurring
 * @property {string} asOfDate
 * @property {string} endDate
 * @property {(month: string, offset: number) => string} shiftMonth
 * @property {(day: string) => Date} parseDate
 * @property {(account: any) => string} nameOf
 */

/** @param {Scene} scene */
function collectPendingTransactions({ accounts, transactions, asOfDate, endDate, nameOf }) {
  const accountById = (id) => accounts.find((account) => account.id === id);
  const items = [];
  for (const tx of transactions) {
    if (isPaid(tx) || !tx.date || tx.date > endDate) continue;
    const source = accountById(tx.accountId);
    const destination = tx.toAccountId ? accountById(tx.toAccountId) : null;
    let deltaCents = 0;
    let kind = tx.type;
    if (tx.type === 'in') {
      if (isCreditAccount(source)) continue;
      deltaCents = tx.cents;
    } else if (tx.type === 'out') {
      if (isCreditAccount(source)) continue;
      deltaCents = -tx.cents;
    } else if (tx.type === 'tr') {
      const fromCredit = isCreditAccount(source);
      const toCredit = isCreditAccount(destination);
      if (fromCredit === toCredit) continue;
      deltaCents = toCredit ? -tx.cents : tx.cents;
      kind = toCredit ? 'invoice' : 'in';
    }
    if (!deltaCents) continue;
    const overdue = tx.date < asOfDate;
    const effectiveDate = overdue ? asOfDate : tx.date;
    items.push({
      id: `tx-${tx.id}`,
      date: effectiveDate,
      originalDate: tx.date,
      overdue,
      kind,
      label: tx.desc || tx.category || (kind === 'invoice' ? 'Pagamento de fatura' : 'Lançamento'),
      detail: source ? nameOf(source) : '',
      deltaCents,
      projected: false,
    });
  }
  return items;
}

const isLaunched = (transactions, { recId, date }) =>
  transactions.some((tx) => tx.recId === recId && tx.date.startsWith(date.slice(0, 7)));

/** A conta fixa dos meses que ainda não foram lançados. A apagada de um mês já lançado não volta. @param {Scene} scene */
function collectExpectedBills({ accounts, transactions, recurring, asOfDate, endDate, shiftMonth, nameOf }) {
  const items = [];
  for (let month = asOfDate.slice(0, 7); month <= endDate.slice(0, 7); month = shiftMonth(month, 1)) {
    for (const bill of expectedBills({ recurring }, month)) {
      const account = accounts.find(({ id }) => id === bill.accountId);
      const isInside = bill.date >= asOfDate && bill.date <= endDate;
      if (!account || isCreditAccount(account) || !isInside || isLaunched(transactions, bill)) continue;
      items.push({
        id: `rec-${bill.id}`,
        date: bill.date,
        originalDate: bill.date,
        overdue: false,
        kind: bill.type === 'in' ? 'in' : 'out',
        label: bill.desc || bill.category || 'Lançamento fixo',
        detail: `${nameOf(account)} · fixo previsto`,
        deltaCents: bill.type === 'in' ? bill.cents : -bill.cents,
        projected: true,
      });
    }
  }
  return items;
}

/** Quanto as contas fixas do cartão ainda vão pôr nesta fatura. @param {any} card @param {string} month @param {Scene} scene */
const expectedOnCard = (card, month, { transactions, recurring, shiftMonth, parseDate }) =>
  [shiftMonth(month, -1), month]
    .flatMap((other) => expectedBills({ recurring }, other))
    .filter(
      (bill) =>
        bill.type === 'out' &&
        bill.accountId === card.id &&
        invoiceMonth(card, bill.date, shiftMonth, parseDate) === month &&
        !isLaunched(transactions, bill),
    )
    .reduce((total, { cents }) => total + cents, 0);

/** Em que pé a fatura está. @param {string} month @param {string} openMonth @param {boolean} overdue @param {number} installments */
function invoiceDetail(month, openMonth, overdue, installments) {
  if (overdue) return 'Fatura vencida';
  if (installments) return `${installments} ${installments === 1 ? 'parcela prevista' : 'parcelas previstas'}`;
  if (month < openMonth) return 'Fatura fechada';
  return month > openMonth ? 'Fatura futura' : 'Fatura aberta';
}

/** @param {Scene} scene */
function collectCardInvoices(scene) {
  const { accounts, transactions, asOfDate, endDate, shiftMonth, parseDate, nameOf } = scene;
  const items = [];
  const finance = { tx: transactions };
  const helpers = { shiftMonth, parseDate };

  for (const card of accounts.filter(isCreditAccount)) {
    if (!card.dueDay) continue;
    const { openMonth, payable } = cardStatements(finance, card, asOfDate, helpers);
    const totals = new Map();
    for (const statement of payable) {
      totals.set(statement.month, (totals.get(statement.month) || 0) + statement.cents);
    }
    for (let offset = 0; offset <= 5; offset++) {
      const month = shiftMonth(openMonth, offset);
      const extra = expectedOnCard(card, month, scene);
      if (extra) totals.set(month, (totals.get(month) || 0) + extra);
    }
    for (const [month, total] of totals) {
      const dueDate = invoiceDueDate(card, month, shiftMonth);
      if (!dueDate || dueDate > endDate || total <= 0) continue;
      const overdue = dueDate < asOfDate;
      const future = month > openMonth;
      const installments = future ? cardInvoice(finance, card, month, helpers).installmentCount : 0;
      items.push({
        id: `inv-${card.id}-${month}`,
        date: overdue ? asOfDate : dueDate,
        originalDate: dueDate,
        overdue,
        kind: 'invoice',
        label: `Fatura ${nameOf(card)}`,
        detail: invoiceDetail(month, openMonth, overdue, installments),
        deltaCents: -total,
        projected: future,
      });
    }
  }
  return items;
}

export function buildCashflowForecast({
  accounts = [],
  transactions = [],
  recurring = [],
  asOfDate,
  horizonDays = 30,
  shiftMonth = defaultShiftMonth,
  parseDate = defaultParseDate,
  accountDisplayName = (account) => account?.name || 'Conta',
} = {}) {
  const days = FORECAST_HORIZONS.includes(horizonDays) ? horizonDays : 30;
  const startBalanceCents = netAccountBalance(accounts, transactions);
  const endDate = addDays(asOfDate, days);
  const nameOf = accountDisplayName;
  const scene = { accounts, transactions, recurring, asOfDate, endDate, shiftMonth, parseDate, nameOf };

  const rawEvents = [
    ...collectPendingTransactions(scene),
    ...collectExpectedBills(scene),
    ...collectCardInvoices(scene),
  ].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      Number(b.deltaCents > 0) - Number(a.deltaCents > 0) ||
      Math.abs(b.deltaCents) - Math.abs(a.deltaCents) ||
      a.label.localeCompare(b.label, 'pt-BR'),
  );

  const byDay = new Map();
  let totalInCents = 0;
  let totalOutCents = 0;
  for (const event of rawEvents) {
    if (event.deltaCents > 0) totalInCents += event.deltaCents;
    else totalOutCents += Math.abs(event.deltaCents);
    if (!byDay.has(event.date)) byDay.set(event.date, []);
    byDay.get(event.date).push(event);
  }

  let running = startBalanceCents;
  const points = [];
  const eventDays = [];
  let lowestPoint = { date: asOfDate, balanceCents: startBalanceCents };
  let highestPoint = { date: asOfDate, balanceCents: startBalanceCents };
  let firstNegativeDate = startBalanceCents < 0 ? asOfDate : null;

  for (let offset = 0; offset <= days; offset++) {
    const date = addDays(asOfDate, offset);
    const items = byDay.get(date) || [];
    const deltaCents = items.reduce((sum, item) => sum + item.deltaCents, 0);
    running += deltaCents;
    points.push({ date, balanceCents: running });
    if (items.length) {
      eventDays.push({ date, deltaCents, balanceCents: running, items });
    }
    if (running < lowestPoint.balanceCents) lowestPoint = { date, balanceCents: running };
    if (running > highestPoint.balanceCents) highestPoint = { date, balanceCents: running };
    if (firstNegativeDate === null && running < 0) firstNegativeDate = date;
  }

  return {
    asOfDate,
    endDate,
    horizonDays: days,
    startBalanceCents,
    endBalanceCents: running,
    totalInCents,
    totalOutCents,
    netChangeCents: totalInCents - totalOutCents,
    lowestPoint,
    highestPoint,
    firstNegativeDate,
    points,
    eventDays,
  };
}
