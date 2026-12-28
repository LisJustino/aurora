// @ts-check
// O mês de Finanças: quanto entrou, quanto saiu, o que falta e para onde foi. Só conta, não toca na tela.
import { MESES, MESES_L, shiftMonth } from '../../utils/dates.js';
import { comingInvoices, invoiceItems, isDatedMoney, moneyItem } from '../day/describe.js';
import { capitalize } from '../day/labels.js';
import { groupBudgetTotals } from './budget-scope.js';
import { byCategory, isCreditAccount, isPaid, monthStats } from './calculations.js';
import { buildCashflowForecast } from './cashflow-forecast.js';
import { financeMonthOf, financeMonthRange, normalizeFinanceMonthStartDay } from './period.js';
import { accountGroups } from './wallet.js';

/** @typedef {'all' | 'pf' | 'pj'} Scope */
export const SCOPE_NAMES = { all: 'Tudo', pf: 'Pessoal', pj: 'Empresa' };

const MONTHS_SHOWN = 6;
const MONTHS_AHEAD = 3;
// Cobre o mês inteiro mesmo quando ele começa no dia do salário.
const FORECAST_DAYS = 60;

export const monthStart = (prefs) => normalizeFinanceMonthStartDay(prefs.financeMonthStartDay);
export const hasBusiness = ({ accounts }) => accounts.some(({ pj }) => pj === true);

/**
 * Só as contas pessoais ou só as da empresa. O que passa de um lado para o outro deixa de ser transferência: sai da
 * empresa e entra para a pessoa.
 * @param {any} finance
 * @param {Scope} scope
 */
export function scopedFinance(finance, scope) {
  if (scope === 'all' || !hasBusiness(finance)) return finance;
  const accounts = finance.accounts.filter(({ pj }) => (pj === true) === (scope === 'pj'));
  const own = new Set(accounts.map(({ id }) => id));
  const tx = finance.tx.flatMap((entry) => {
    const isFromHere = own.has(entry.accountId);
    if (entry.type !== 'tr' || isFromHere === own.has(entry.toAccountId)) return isFromHere ? [entry] : [];
    const crossing = { ...entry, category: 'Transferência', toAccountId: undefined, isCrossing: true };
    return isFromHere
      ? [{ ...crossing, type: 'out' }]
      : [{ ...crossing, type: 'in', accountId: entry.toAccountId, cents: entry.cents - (entry.interestCents || 0) }];
  });
  return { ...finance, accounts, tx, recurring: (finance.recurring || []).filter((item) => own.has(item.accountId)) };
}

export function monthTitle(month, today) {
  const name = capitalize(MESES_L[Number(month.slice(5)) - 1]);
  return month.slice(0, 4) === today.slice(0, 4) ? name : `${name} de ${month.slice(0, 4)}`;
}

/** Do primeiro mês com lançamento até três meses à frente. */
export function monthLimits(finance, prefs, today) {
  const start = monthStart(prefs);
  const current = financeMonthOf(today, start);
  const first = finance.tx.reduce((least, { date }) => {
    const month = financeMonthOf(date, start);
    return month < least ? month : least;
  }, current);
  return { first, current, last: shiftMonth(current, MONTHS_AHEAD) };
}

const sum = (items) => items.reduce((total, { cents }) => total + cents, 0);
const byDay = (a, b) => a.day.localeCompare(b.day);

/** O que ainda falta: no mês de agora entra também o que atrasou de antes. */
function waitingItems(finance, { from, to }, isCurrent, today) {
  const isInside = (day) => day <= to && (isCurrent || day >= from);
  const money = finance.tx
    .filter((tx) => !isPaid(tx) && isDatedMoney(finance, tx) && isInside(tx.date))
    .map((tx) => moneyItem(tx, today));
  const invoices = [...invoiceItems(finance, today), ...comingInvoices(finance, today)].filter(
    ({ done, day }) => !done && isInside(day),
  );
  return {
    toPay: [...money.filter(({ kind }) => kind === 'bill'), ...invoices].sort(byDay),
    toReceive: money.filter(({ kind }) => kind === 'income').sort(byDay),
  };
}

function balances(finance, day, today) {
  const forecast = buildCashflowForecast(
    /** @type {any} */ ({
      accounts: finance.accounts,
      transactions: finance.tx,
      recurring: finance.recurring,
      asOfDate: today,
      horizonDays: FORECAST_DAYS,
    }),
  );
  return {
    today: forecast.startBalanceCents,
    saved: accountGroups(finance).saved.cents,
    atEnd: forecast.points.find(({ date }) => date === day)?.balanceCents ?? forecast.endBalanceCents,
  };
}

/**
 * @param {any} account
 * @param {string} month `AAAA-MM`
 * @param {{ today: string, scope?: Scope }} options
 */
export function monthOverview({ finance, settings: { prefs } }, month, { today, scope = 'all' }) {
  const own = scopedFinance(finance, scope);
  const start = monthStart(prefs);
  const range = financeMonthRange(month, start);
  const { current } = monthLimits(finance, prefs, today);
  const accountOf = (id) => own.accounts.find((account) => account.id === id);
  const statsOf = (other) => monthStats(own.tx, other, accountOf, start);
  const { tx, inAll, outAll } = statsOf(month);
  const waiting = waitingItems(own, range, month === current, today);
  const totals = groupBudgetTotals(byCategory(tx, 'out'), finance.budgets, prefs.financeBudgetSettings);
  const history = Array.from({ length: MONTHS_SHOWN }, (_, index) => shiftMonth(current, index - MONTHS_SHOWN + 1)).map(
    (other) => ({ month: other, name: MESES[Number(other.slice(5)) - 1], cents: statsOf(other).outAll }),
  );
  const closed = history.slice(0, -1).filter(({ cents }) => cents);
  return {
    range,
    isCurrent: month === current,
    isAhead: month > current,
    inCents: inAll,
    outCents: outAll,
    leftCents: inAll - outAll,
    ...waiting,
    toPayCents: sum(waiting.toPay),
    toReceiveCents: sum(waiting.toReceive),
    latest: own.tx
      .filter((entry) => isPaid(entry) && entry.date <= today && entry.date >= range.from && entry.date <= range.to)
      .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0)),
    categories: totals.map(([name, cents]) => ({
      name,
      cents,
      limitCents: categoryLimit(finance, name, scope),
    })),
    history: closed.length ? history : [],
    averageCents: closed.length ? Math.round(sum(closed) / closed.length) : 0,
    balance:
      month === current && own.accounts.some((account) => !isCreditAccount(account))
        ? balances(own, range.to, today)
        : null,
  };
}

/** Quanto uma categoria levou em cada um dos últimos meses. @param {any} account @param {Scope} [scope] */
export function categoryHistory({ finance, settings: { prefs } }, category, month, scope = 'all') {
  const start = monthStart(prefs);
  const { tx: own } = scopedFinance(finance, scope);
  return Array.from({ length: MONTHS_SHOWN }, (_, index) => shiftMonth(month, index - MONTHS_SHOWN + 1)).map(
    (other) => {
      const spent = byCategory(
        own.filter((tx) => financeMonthOf(tx.date, start) === other),
        'out',
      );
      const totals = groupBudgetTotals(spent, finance.budgets, prefs.financeBudgetSettings);
      return {
        month: other,
        name: MESES[Number(other.slice(5)) - 1],
        cents: totals.find(([name]) => name === category)?.[1] || 0,
      };
    },
  );
}

/** O limite é do gasto pessoal: o filtro da empresa não tem. @param {any} finance @param {string} category @param {Scope} scope */
export const categoryLimit = ({ budgets }, category, scope) => (scope === 'pj' ? 0 : budgets?.[category]?.cents || 0);

/** Zero tira o limite. */
export function setCategoryLimit(finance, category, cents) {
  if (cents > 0) finance.budgets = { ...finance.budgets, [category]: { ...finance.budgets?.[category], cents } };
  else delete finance.budgets?.[category];
}
