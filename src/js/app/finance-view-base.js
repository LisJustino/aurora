import { h } from '../utils/dom.js';
import { addMonths, dayDiff, pad, pk, shiftMonth, today, ymLabel } from '../utils/dates.js';
import {
  accountBalance as balanceForAccount,
  byCategory as summarizeByCategory,
  cardInfo as calculateCardInfo,
  cardStatements as calculateCardStatements,
  isCreditAccount,
  isPaid as transactionIsPaid,
  monthStats as summarizeMonth,
  netAccountBalance,
} from '../features/finance/calculations.js';
import { ACCOUNT_TYPES } from '../features/finance/accounts.js';
import { BANKS, plural } from './core.js';
import { catInfo, S } from './state.js';
import { finStartDay } from './finance-period.js';

// Finanças: contas, meses e fatura do cartão (base usada pelas outras partes)
export const catMeta = (t) => {
  if (t.type === 'tr') return { c: 'color-mix(in srgb, var(--accent) 38%, var(--muted))', i: 'transfer' };
  return catInfo(t.type === 'in' ? 'in' : 'out', t.category);
};
export const outMeta = (n) => catInfo('out', n);
export const ACC_ICON = { checking: 'bank', savings: 'trendUp', investment: 'trendUp', credit: 'card' };
export const isPaid = transactionIsPaid;
export const isCredit = isCreditAccount;
export const accById = (id) => S.finance.accounts.find((a) => a.id === id);
export const accountDisplayName = (account) => {
  const name = account?.name || '';
  const bank = Object.values(BANKS).find((item) => {
    const prefix = name.slice(0, item.name.length);
    return (
      prefix.toLocaleLowerCase('pt-BR') === item.name.toLocaleLowerCase('pt-BR') &&
      (!name[item.name.length] || /[\s\d]/.test(name[item.name.length]))
    );
  });
  return bank
    ? bank.name + name.slice(bank.name.length)
    : name
      ? name[0].toLocaleUpperCase('pt-BR') + name.slice(1)
      : name;
};
export const accountTypeLabel = (account) => ACCOUNT_TYPES[account.type] || account.type;
export const accountOptionLabel = (account) => `${accountDisplayName(account)} · ${accountTypeLabel(account)}`;
export const accName = (id) => {
  const account = accById(id);
  return account ? accountDisplayName(account) : 'Conta removida';
};
export { shiftMonth, ymLabel };
export const accBalance = (account) => balanceForAccount(account, S.finance.tx);
export const netBalance = () => netAccountBalance(S.finance.accounts, S.finance.tx);
export const monthStats = (month) => summarizeMonth(S.finance.tx, month, accById, finStartDay());
export const byCategory = summarizeByCategory;

// fatura do cartão
export const cardInfo = (card) =>
  calculateCardInfo(S.finance, card, today(), {
    shiftMonth,
    parseDate: pk,
    accountBalance: accBalance,
  });
export const cardStatements = (card) =>
  calculateCardStatements(S.finance, card, today(), { shiftMonth, parseDate: pk });
export function nextCardDueDate(card) {
  const due = cardStatements(card).payable[0]?.dueDate || cardInfo(card).due;
  if (!due) return addMonths(today(), 1);
  if (due > today()) return due;
  const nextMonth = shiftMonth(due.slice(0, 7), 1);
  const lastDay = new Date(Number(nextMonth.slice(0, 4)), Number(nextMonth.slice(5, 7)), 0).getDate();
  return `${nextMonth}-${pad(Math.min(Number(due.slice(8, 10)), lastDay))}`;
}
export function scheduledInvoicePrincipal(cardId) {
  return S.finance.tx
    .filter(
      (transaction) => transaction.invoiceInstallment && transaction.toAccountId === cardId && !isPaid(transaction),
    )
    .reduce((sum, transaction) => sum + transaction.cents - (transaction.interestCents || 0), 0);
}
export const cardDueLabel = (date) => {
  if (!date) return '';
  const days = dayDiff(date, today());
  if (days < 0) return h`<span class="badge bad">Vencimento passou</span>`;
  if (days === 0) return h`<span class="badge warn">Vence hoje</span>`;
  if (days <= 7) return h`<span class="badge warn">Vence em ${days} ${plural(days, 'dia', 'dias')}</span>`;
  return '';
};
