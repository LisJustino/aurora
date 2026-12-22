import { budgetSpent, countedBudgets } from './budget-scope.js';
import { financeMonthDays, inFinanceMonth } from './period.js';

export const isPaid = (transaction) => transaction.paid !== false;
export const isCreditAccount = (account) => account && account.type === 'credit';

export function installmentSummary(transactions, transactionId, accountForId, currentMonth) {
  const selected = transactions.find((transaction) => transaction.id === transactionId);
  if (!selected?.groupId || selected.recId) return null;

  const installments = transactions
    .filter(
      (transaction) =>
        transaction.groupId === selected.groupId &&
        transaction.type === selected.type &&
        transaction.accountId === selected.accountId &&
        transaction.toAccountId === selected.toAccountId,
    )
    .sort(
      (a, b) => a.date.localeCompare(b.date) || (a.createdAt || 0) - (b.createdAt || 0) || a.id.localeCompare(b.id),
    );
  if (!installments.length) return null;

  const cardPurchase = selected.type === 'out' && isCreditAccount(accountForId(selected.accountId));
  const remaining = installments.filter((transaction) =>
    cardPurchase ? transaction.date.slice(0, 7) >= currentMonth : !isPaid(transaction),
  );

  return {
    installments,
    selectedIndex: installments.findIndex((transaction) => transaction.id === selected.id),
    endDate: installments[installments.length - 1].date,
    remainingCents: remaining.reduce((total, transaction) => total + transaction.cents, 0),
    remainingCount: remaining.length,
    cardPurchase,
  };
}

export function recurringBillsDueOn(transactions, day) {
  return transactions
    .filter(
      (transaction) =>
        transaction.recId && transaction.type === 'out' && transaction.date === day && !isPaid(transaction),
    )
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}

export const signedAmount = (transaction, accountId) => {
  if (transaction.type === 'in') return transaction.cents;
  if (transaction.type === 'out') return -transaction.cents;
  if (transaction.accountId === accountId) return -transaction.cents;
  if (transaction.invoiceInstallment) {
    return Math.max(0, transaction.cents - (transaction.interestCents || 0));
  }
  return transaction.cents;
};

export function accountBalance(account, transactions) {
  return (
    account.initialCents +
    transactions
      .filter(
        (transaction) =>
          isPaid(transaction) && (transaction.accountId === account.id || transaction.toAccountId === account.id),
      )
      .reduce((sum, transaction) => sum + signedAmount(transaction, account.id), 0)
  );
}

export function accountBalanceOn(account, transactions, date) {
  return (
    account.initialCents +
    transactions
      .filter(
        (transaction) =>
          isPaid(transaction) &&
          (transaction.settledDate || transaction.date) <= date &&
          (transaction.accountId === account.id || transaction.toAccountId === account.id),
      )
      .reduce((sum, transaction) => sum + signedAmount(transaction, account.id), 0)
  );
}

export function netAccountBalance(accounts, transactions) {
  return accounts
    .filter((account) => !isCreditAccount(account))
    .reduce((sum, account) => sum + accountBalance(account, transactions), 0);
}

export function netAccountBalanceOn(accounts, transactions, date) {
  return accounts
    .filter((account) => !isCreditAccount(account))
    .reduce((sum, account) => sum + accountBalanceOn(account, transactions, date), 0);
}

export function linkedGoalProgressCents(goal, accounts, transactions) {
  const account = accounts.find((item) => item.id === goal.linkedAccountId);
  return account && !isCreditAccount(account) ? Math.max(0, accountBalance(account, transactions)) : goal.savedCents;
}

export function projectedNetAccountBalance(accounts, transactions, throughDate, cardInvoices = []) {
  const accountById = (id) => accounts.find((account) => account.id === id);
  const netImpact = (transaction) => {
    if (transaction.type === 'in') {
      return isCreditAccount(accountById(transaction.accountId)) ? 0 : transaction.cents;
    }
    if (transaction.type === 'out') {
      return isCreditAccount(accountById(transaction.accountId)) ? 0 : -transaction.cents;
    }
    return (
      (isCreditAccount(accountById(transaction.toAccountId)) ? 0 : transaction.cents) -
      (isCreditAccount(accountById(transaction.accountId)) ? 0 : transaction.cents)
    );
  };
  const pendingImpact = transactions
    .filter((transaction) => !isPaid(transaction) && transaction.date <= throughDate)
    .reduce((sum, transaction) => sum + netImpact(transaction), 0);
  const invoiceImpact = cardInvoices
    .filter((invoice) => invoice.dueDate && invoice.dueDate <= throughDate)
    .reduce((sum, invoice) => sum + Math.max(0, invoice.cents), 0);
  return netAccountBalance(accounts, transactions) + pendingImpact - invoiceImpact;
}

export function accountForecastOn(account, transactions, date) {
  return transactions
    .filter((tx) => !isPaid(tx) && tx.date <= date && (tx.accountId === account.id || tx.toAccountId === account.id))
    .reduce((sum, tx) => sum + signedAmount(tx, account.id), accountBalanceOn(account, transactions, date));
}

export function goalMonthlyPlan(goal, savedCents, asOfDate) {
  const remainingCents = Math.max(0, (goal.targetCents || 0) - savedCents);
  if (!remainingCents) return { remainingCents: 0, complete: true, months: 0, perMonthCents: 0, overdue: false };
  if (!goal.deadline) return { remainingCents, complete: false, months: null, perMonthCents: null, overdue: false };
  if (goal.deadline <= asOfDate)
    return { remainingCents, complete: false, months: 0, perMonthCents: remainingCents, overdue: true };
  const [fromYear, fromMonth, fromDay] = asOfDate.split('-').map(Number);
  const [toYear, toMonth, toDay] = goal.deadline.split('-').map(Number);
  const months = Math.max(1, (toYear - fromYear) * 12 + (toMonth - fromMonth) + (toDay > fromDay ? 1 : 0));
  return { remainingCents, complete: false, months, perMonthCents: Math.ceil(remainingCents / months), overdue: false };
}

export function balanceSplit(accounts, transactions) {
  const noncredit = accounts.filter((account) => !isCreditAccount(account));
  const saved = noncredit.filter((account) => account.type === 'savings' || account.type === 'investment');
  const savedCents = saved.reduce((sum, account) => sum + accountBalance(account, transactions), 0);
  const total = netAccountBalance(accounts, transactions);
  return { hasSaved: saved.length > 0, savedCents, availableCents: total - savedCents };
}

export function savingsRatePercent(incomeCents, expenseCents) {
  return incomeCents > 0 ? Math.round(((incomeCents - expenseCents) / incomeCents) * 100) : null;
}

export function monthStats(transactions, month, accountForId, startDay = 1) {
  const monthTransactions = transactions.filter(
    (transaction) => inFinanceMonth(transaction.date, month, startDay) && transaction.type !== 'tr',
  );
  const sum = (predicate) =>
    monthTransactions.filter(predicate).reduce((total, transaction) => total + transaction.cents, 0);
  return {
    tx: monthTransactions,
    inAll: sum((transaction) => transaction.type === 'in'),
    inPaid: sum((transaction) => transaction.type === 'in' && isPaid(transaction)),
    inPending: sum((transaction) => transaction.type === 'in' && !isPaid(transaction)),
    outAll: sum((transaction) => transaction.type === 'out'),
    outPaid: sum(
      (transaction) =>
        transaction.type === 'out' && isPaid(transaction) && !isCreditAccount(accountForId(transaction.accountId)),
    ),
    outPending: sum(
      (transaction) =>
        transaction.type === 'out' && !isPaid(transaction) && !isCreditAccount(accountForId(transaction.accountId)),
    ),
    cardOut: sum((transaction) => transaction.type === 'out' && isCreditAccount(accountForId(transaction.accountId))),
  };
}

export function reportTransactions(transactions, month, accountForId, basis = 'competence', startDay = 1) {
  if (basis === 'competence') {
    return transactions.filter(
      (transaction) => inFinanceMonth(transaction.date, month, startDay) && transaction.type !== 'tr',
    );
  }
  if (basis !== 'cash') return [];

  return transactions.flatMap((transaction) => {
    if (!isPaid(transaction)) return [];
    const date = transaction.settledDate || transaction.date;
    if (!inFinanceMonth(date, month, startDay)) return [];

    if (transaction.type === 'in' || transaction.type === 'out') {
      if (isCreditAccount(accountForId(transaction.accountId))) return [];
      return [{ ...transaction, date }];
    }

    const source = accountForId(transaction.accountId);
    const destination = accountForId(transaction.toAccountId);
    if (isCreditAccount(source) || !isCreditAccount(destination)) return [];
    return [
      {
        ...transaction,
        type: 'out',
        category: 'Pagamento de fatura',
        desc: transaction.desc || 'Pagamento de fatura',
        date,
      },
    ];
  });
}

export function reportMonthStats(transactions, month, accountForId, basis = 'competence', startDay = 1) {
  return monthStats(
    reportTransactions(transactions, month, accountForId, basis, startDay),
    month,
    accountForId,
    startDay,
  );
}

export function byCategory(transactions, kind) {
  const totals = new Map();
  transactions
    .filter((transaction) => transaction.type === kind)
    .forEach((transaction) => {
      totals.set(transaction.category, (totals.get(transaction.category) || 0) + transaction.cents);
    });
  return [...totals.entries()].sort((a, b) => b[1] - a[1]);
}

export function expenseBudgetByCategory(transactions, month, asOfDate, startDay = 1) {
  const expenses = transactions.filter(
    (transaction) => transaction.type === 'out' && inFinanceMonth(transaction.date, month, startDay),
  );
  return {
    total: byCategory(expenses, 'out'),
    throughToday: byCategory(
      expenses.filter((transaction) => transaction.date <= asOfDate),
      'out',
    ),
    afterToday: byCategory(
      expenses.filter((transaction) => transaction.date > asOfDate),
      'out',
    ),
  };
}

export function dailyBudgetRoom(budgets, transactions, month, asOfDate, startDay = 1, settings = {}) {
  const totals = expenseBudgetByCategory(transactions, month, asOfDate, startDay).total;
  const limited = countedBudgets(budgets, settings);
  const limitCents = limited.reduce((sum, [, budget]) => sum + budget.cents, 0);
  const spentCents = limited.reduce((sum, [category]) => sum + budgetSpent(totals, settings, category), 0);
  const daysLeft = financeMonthDays(month, startDay, asOfDate).left;
  return {
    hasLimits: limited.length > 0,
    limitCents,
    spentCents,
    remainingCents: Math.max(0, limitCents - spentCents),
    overCents: Math.max(0, spentCents - limitCents),
    daysLeft,
    perDayCents: daysLeft && limitCents > spentCents ? Math.floor((limitCents - spentCents) / daysLeft) : 0,
  };
}

export function monthlyCloseSummary(transactions, month, accountForId, startDay = 1) {
  const summary = monthStats(transactions, month, accountForId, startDay);
  const pending = summary.tx.filter(
    (transaction) => !isPaid(transaction) && !isCreditAccount(accountForId(transaction.accountId)),
  );
  const recurring = summary.tx.filter((transaction) => transaction.recId);
  const topExpense = byCategory(summary.tx, 'out')[0] || null;
  return {
    ...summary,
    resultCents: summary.inAll - summary.outAll,
    pendingInCents: pending
      .filter((transaction) => transaction.type === 'in')
      .reduce((total, transaction) => total + transaction.cents, 0),
    pendingOutCents: pending
      .filter((transaction) => transaction.type === 'out')
      .reduce((total, transaction) => total + transaction.cents, 0),
    recurringCents: recurring.reduce((total, transaction) => total + transaction.cents, 0),
    recurringCount: recurring.length,
    topExpense,
  };
}

export function invoiceMonth(card, date, shiftMonth, parseDate) {
  const parsed = parseDate(date);
  let month = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}`;
  // Sem dia de fechamento, o vencimento serve de corte: a compra nunca cai numa fatura já vencida.
  const cutoff = card.closingDay || card.dueDay;
  if (cutoff && parsed.getDate() > cutoff) month = shiftMonth(month, 1);
  return month;
}

const clampedDay = (month, day) => {
  const lastDay = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  return `${month}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
};

export function invoiceDueDate(card, month, shiftMonth) {
  if (!card.dueDay) return null;
  const dueMonth = card.closingDay && card.dueDay <= card.closingDay ? shiftMonth(month, 1) : month;
  return clampedDay(dueMonth, card.dueDay);
}

function cardCreditsTotal(transactions, card) {
  const initialCredit = Math.max(0, card.initialCents || 0);
  const credits = transactions
    .filter(
      (transaction) =>
        isPaid(transaction) &&
        ((transaction.type === 'tr' && transaction.toAccountId === card.id) ||
          (transaction.type === 'in' && transaction.accountId === card.id)),
    )
    .reduce((sum, transaction) => sum + signedAmount(transaction, card.id), 0);
  return initialCredit + credits;
}

export function cardInvoice(finance, card, month, helpers) {
  const { shiftMonth, parseDate } = helpers;
  const purchases = [];
  let priorPurchasesCents = 0;
  for (const transaction of finance.tx) {
    if (transaction.accountId !== card.id || transaction.type !== 'out') continue;
    const txMonth = invoiceMonth(card, transaction.date, shiftMonth, parseDate);
    if (txMonth === month) purchases.push(transaction);
    else if (txMonth < month) priorPurchasesCents += transaction.cents;
  }
  purchases.sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
  const total = purchases.reduce((sum, transaction) => sum + transaction.cents, 0);
  const priorDebt = Math.max(0, -(card.initialCents || 0)) + priorPurchasesCents;
  const creditsRemaining = Math.max(0, cardCreditsTotal(finance.tx, card) - priorDebt);
  const paidCents = Math.min(total, creditsRemaining);
  const remainingCents = Math.max(0, total - paidCents);
  return {
    month,
    purchases,
    total,
    paidCents,
    remainingCents,
    closingDate: card.closingDay ? clampedDay(month, card.closingDay) : null,
    dueDate: invoiceDueDate(card, month, shiftMonth),
    installmentCount: purchases.filter((transaction) => transaction.groupId).length,
  };
}

export function cardInfo(finance, card, currentDate, helpers) {
  const { shiftMonth, parseDate, accountBalance: balanceFor } = helpers;
  const month = invoiceMonth(card, currentDate, shiftMonth, parseDate);
  let total = 0;
  let futureCents = 0;
  let futureCount = 0;
  for (const transaction of finance.tx) {
    if (transaction.accountId !== card.id || transaction.type !== 'out') continue;
    const txMonth = invoiceMonth(card, transaction.date, shiftMonth, parseDate);
    if (txMonth === month) {
      total += transaction.cents;
    } else if (txMonth > month) {
      futureCents += transaction.cents;
      futureCount += 1;
    }
  }
  const dueDate = invoiceDueDate(card, month, shiftMonth);
  // Assinatura só ocupa o limite quando chega o dia; parcelamento ocupa o total desde a compra.
  const futureRecurring = finance.tx
    .filter((tx) => tx.accountId === card.id && tx.type === 'out' && tx.recId && tx.date > currentDate)
    .reduce((sum, tx) => sum + tx.cents, 0);
  const used = Math.max(0, -balanceFor(card) - futureRecurring);
  const futureCommittedCents = Math.min(used, futureCents);
  const currentDueCents = Math.max(0, used - futureCents);
  const hasLimit = Boolean(card.limitCents > 0);
  const avail = hasLimit ? Math.max(0, card.limitCents - used) : null;
  const overLimitCents = hasLimit ? Math.max(0, used - card.limitCents) : 0;
  const percent = hasLimit ? Math.round((used / card.limitCents) * 100) : 0;
  return {
    ym: month,
    total,
    due: dueDate,
    used,
    avail,
    futureCents,
    futureCount,
    futureCommittedCents,
    currentDueCents,
    overLimitCents,
    percent,
  };
}

export function creditPurchaseLimitImpact(
  card,
  info,
  {
    amountCents,
    repeat = 'none',
    times = 1,
    currentInstallment = 1,
    amountMode = 'total',
    date = '',
    shiftMonth,
    parseDate,
  },
) {
  if (!isCreditAccount(card) || !Number.isSafeInteger(amountCents) || amountCents <= 0) return null;
  const isParcel = repeat === 'parcel' && Number.isInteger(times) && times >= 2 && times <= 60;
  const firstInstallment = isParcel ? Math.min(Math.max(1, Number(currentInstallment) || 1), times) : 1;
  const installmentsToCreate = isParcel ? times - firstInstallment + 1 : 1;
  const firstParcelCents = isParcel
    ? amountMode === 'installment'
      ? amountCents
      : Math.floor(amountCents / times) + (firstInstallment === 1 ? amountCents % times : 0)
    : amountCents;
  const otherParcelCents = isParcel
    ? amountMode === 'installment'
      ? amountCents
      : Math.floor(amountCents / times)
    : 0;
  const committedCents = isParcel ? firstParcelCents + otherParcelCents * (installmentsToCreate - 1) : amountCents;
  const firstInvoiceMonth = date ? invoiceMonth(card, date, shiftMonth, parseDate) : info.ym;
  const hasLimit = Boolean(card.limitCents > 0);
  const nextUsedCents = info.used + committedCents;
  const nextAvailCents = hasLimit ? Math.max(0, card.limitCents - nextUsedCents) : null;
  const overLimitCents = hasLimit ? Math.max(0, nextUsedCents - card.limitCents) : 0;
  return {
    isParcel,
    times: isParcel ? times : 1,
    firstInstallment,
    installmentsToCreate,
    firstParcelCents,
    committedCents,
    firstInvoiceMonth,
    hasLimit,
    nextUsedCents,
    nextAvailCents,
    overLimitCents,
    exceedsLimit: overLimitCents > 0,
  };
}

// O que falta pagar de cada fatura. Os pagamentos abatem sempre a fatura mais antiga.
export function cardStatements(finance, card, currentDate, helpers) {
  const { shiftMonth, parseDate } = helpers;
  const openMonth = invoiceMonth(card, currentDate, shiftMonth, parseDate);
  const scheduled = finance.tx
    .filter((tx) => tx.invoiceInstallment && tx.toAccountId === card.id && !isPaid(tx))
    .reduce((sum, tx) => sum + tx.cents - (tx.interestCents || 0), 0);
  const owed = Math.max(0, -accountBalance(card, finance.tx) - scheduled);
  const byMonth = new Map();
  let hasClosedPurchase = false;
  for (const tx of finance.tx) {
    if (tx.accountId !== card.id || tx.type !== 'out') continue;
    const month = invoiceMonth(card, tx.date, shiftMonth, parseDate);
    if (month < openMonth) hasClosedPurchase = true;
    else byMonth.set(month, (byMonth.get(month) || 0) + tx.cents);
  }
  const fromOpen = [...byMonth.values()].reduce((sum, cents) => sum + cents, 0);
  const closedCents = Math.max(0, owed - fromOpen);
  let remaining = owed - closedCents;
  const upcoming = [];
  for (const month of [...byMonth.keys()].sort().reverse()) {
    const cents = Math.min(byMonth.get(month), remaining);
    remaining -= cents;
    if (cents > 0) upcoming.unshift({ month, cents, dueDate: invoiceDueDate(card, month, shiftMonth) });
  }
  let closed = null;
  if (closedCents > 0) {
    let month = shiftMonth(openMonth, -1);
    const due = invoiceDueDate(card, month, shiftMonth);
    // Dívida inicial do cadastro, sem compras antigas, não nasce vencida.
    if (!hasClosedPurchase && due && due < currentDate) month = openMonth;
    closed = { month, cents: closedCents, dueDate: invoiceDueDate(card, month, shiftMonth) };
  }
  return { openMonth, closed, upcoming, payable: closed ? [closed, ...upcoming] : upcoming };
}
