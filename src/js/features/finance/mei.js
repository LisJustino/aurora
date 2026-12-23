// @ts-check
// O ano do MEI. O que se acompanha fica na conta da empresa; os DAS marcados à mão, em `preferences.meiDas`.
import { pad } from '../../utils/dates.js';
import { accountBalance, isPaid } from './calculations.js';
import { isDasCharge, MEI_CONTROLS, meiSummary } from './insights.js';

const ICONS = {
  revenue: 'pie-chart',
  das: 'calendar-check',
  dasn: 'file-earmark-text',
  draws: 'person',
  expenses: 'bag',
};

export const meiAccounts = ({ accounts }) => accounts.filter(({ mei }) => Array.isArray(mei));

const dasOf = (finance, month) =>
  finance.tx.filter((tx) => tx.type === 'out' && tx.date.startsWith(month) && isDasCharge(tx));

/** @param {any} account @param {number} year @param {string} today */
export function meiOverview({ finance, settings: { prefs } }, year, today) {
  const own = meiAccounts(finance);
  if (!own.length) return null;
  const marked = finance.accounts.map((account) => ({ ...account, pj: Array.isArray(account.mei) }));
  return {
    ...meiSummary(finance.tx, marked, year, today),
    accounts: own.map((account) => ({ account, cents: accountBalance(account, finance.tx) })),
    controls: MEI_CONTROLS.map(([key, title]) => [key, title, ICONS[key]]),
    shows: (key) => own.some(({ mei }) => mei.includes(key)),
    dasMonths: Array.from({ length: 12 }, (_, index) => {
      const month = `${year}-${pad(index + 1)}`;
      const charges = dasOf(finance, month);
      return { month, paid: charges.length ? charges.every(isPaid) : prefs.meiDas?.[month] === true };
    }),
  };
}

/** Marca o DAS de um mês. Se ele foi lançado, é o lançamento que muda. */
export function toggleDas({ finance, settings: { prefs } }, month, today) {
  const charges = dasOf(finance, month);
  if (!charges.length) {
    const { [month]: isMarked, ...others } = prefs.meiDas || {};
    prefs.meiDas = isMarked ? others : { ...others, [month]: true };
    return;
  }
  const paid = !charges.every(isPaid);
  for (const tx of charges) {
    tx.paid = paid;
    if (paid) tx.settledDate = tx.date < today ? tx.date : today;
    else delete tx.settledDate;
  }
}

export function toggleMeiControl({ finance }, key) {
  const own = meiAccounts(finance);
  const isOn = own.some(({ mei }) => mei.includes(key));
  for (const account of own)
    account.mei = isOn ? account.mei.filter((other) => other !== key) : [...new Set([...account.mei, key])];
}
