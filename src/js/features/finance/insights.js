// Leituras prontas de Finanças: limite nos próximos meses, melhor dia de compra, assinaturas,
// reserva de emergência, resumo do ano para o imposto de renda e o MEI. Só lê os lançamentos; não guarda nada.
import {
  accountBalanceOn,
  balanceSplit,
  invoiceDueDate,
  invoiceMonth,
  isCreditAccount,
  isPaid,
  monthStats,
} from './calculations.js';

const fold = (value) =>
  String(value ?? '')
    .toLocaleLowerCase('pt-BR')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
const parseDay = (key) => {
  const [y, m, d] = String(key).split('-').map(Number);
  return new Date(y, m - 1, d);
};
const daysBetween = (later, earlier) => Math.round((parseDay(later) - parseDay(earlier)) / 864e5);

// ---------- Limite do cartão mês a mês ----------
// Para cada fatura, do mês aberto em diante: quanto já está nela e quanto do limite fica livre depois de pagá-la.
export function futureLimitByMonth(finance, card, currentDate, { shiftMonth, parseDate }, count = 6) {
  if (!isCreditAccount(card)) return [];
  const openMonth = invoiceMonth(card, currentDate, shiftMonth, parseDate);
  const byMonth = new Map();
  for (const tx of finance.tx || []) {
    if (tx.accountId !== card.id || tx.type !== 'out') continue;
    // Assinaturas futuras só entram quando chega o dia, como no limite usado.
    if (tx.recId && tx.date > currentDate) continue;
    const month = invoiceMonth(card, tx.date, shiftMonth, parseDate);
    if (month < openMonth) continue;
    byMonth.set(month, (byMonth.get(month) || 0) + tx.cents);
  }
  const months = [...byMonth.keys()].sort();
  if (!months.some((month) => month > openMonth)) return [];
  const rows = [];
  let after = months.reduce((sum, month) => sum + byMonth.get(month), 0);
  for (let month = openMonth; month <= months[months.length - 1] && rows.length < count; month = shiftMonth(month, 1)) {
    const cents = byMonth.get(month) || 0;
    after -= cents;
    rows.push({
      month,
      cents,
      dueDate: invoiceDueDate(card, month, shiftMonth),
      committedAfterCents: after,
      freeAfterCents: card.limitCents > 0 ? Math.max(0, card.limitCents - after) : null,
    });
  }
  return rows;
}

// ---------- Melhor dia de compra ----------
// O dia seguinte ao fechamento: a compra entra na fatura do mês seguinte e dá o maior prazo para pagar.
export function bestPurchaseDay(card, currentDate, { shiftMonth, parseDate }) {
  if (!isCreditAccount(card) || !card.closingDay) return null;
  const bestDay = card.closingDay >= 31 ? 1 : card.closingDay + 1;
  const month = invoiceMonth(card, currentDate, shiftMonth, parseDate);
  const dueDate = invoiceDueDate(card, month, shiftMonth);
  const today = Number(currentDate.slice(8, 10));
  const daysSinceClosing = today > card.closingDay ? today - card.closingDay : null;
  return {
    bestDay,
    todayInvoiceMonth: month,
    todayDueDate: dueDate,
    todayDaysToPay: dueDate ? daysBetween(dueDate, currentDate) : null,
    // Até 5 dias depois do fechamento ainda é uma boa hora para compras grandes.
    goodTimeNow: daysSinceClosing !== null && daysSinceClosing <= 5,
  };
}

// ---------- Assinaturas ----------
export const isSubscriptionCategory = (category) => fold(category).startsWith('assinatura');

function lastTwoCharges(transactions, recurrenceId, todayIso) {
  const charges = transactions
    .filter((tx) => tx.recId === recurrenceId && tx.date <= todayIso)
    .sort((a, b) => b.date.localeCompare(a.date));
  const latest = charges[0];
  const previous = latest && charges.find((tx) => tx.date.slice(0, 7) < latest.date.slice(0, 7));
  return { latest, previous };
}

export function subscriptionSummary(recurring, transactions, todayIso) {
  const active = (recurring || []).filter((item) => !item.paused && item.type === 'out');
  const items = active.filter((item) => isSubscriptionCategory(item.category)).sort((a, b) => b.cents - a.cents);
  const monthlyCents = items.reduce((sum, item) => sum + item.cents, 0);
  const increases = [];
  for (const item of active) {
    const { latest, previous } = lastTwoCharges(transactions || [], item.id, todayIso);
    const nextCents = item.cents;
    const lastCents = latest?.cents;
    if (latest && previous && latest.cents > previous.cents) {
      increases.push({ recurrence: item, fromCents: previous.cents, toCents: latest.cents, since: latest.date });
    } else if (latest && nextCents > lastCents) {
      increases.push({ recurrence: item, fromCents: lastCents, toCents: nextCents, since: null });
    }
  }
  return {
    items,
    monthlyCents,
    yearlyCents: monthlyCents * 12,
    fixedCount: active.length,
    fixedMonthlyCents: active.reduce((sum, item) => sum + item.cents, 0),
    increases,
  };
}

// ---------- Reserva de emergência ----------
// Base: a média do que saiu nos últimos 3 meses fechados. Sem histórico, as despesas fixas.
export function emergencyFund(
  { transactions, accounts, recurring, currentMonth, accountForId, startDay = 1, shiftMonth },
  months = 6,
) {
  const totals = [];
  for (let back = 1; back <= 3; back++) {
    const month = shiftMonth(currentMonth, -back);
    const cents = monthStats(transactions, month, accountForId, startDay).outAll;
    if (cents > 0) totals.push(cents);
  }
  const fixedCents = (recurring || [])
    .filter((item) => !item.paused && item.type === 'out')
    .reduce((sum, item) => sum + item.cents, 0);
  const basis = totals.length ? 'average' : fixedCents > 0 ? 'fixed' : null;
  const monthlyCents = totals.length
    ? Math.round(totals.reduce((sum, cents) => sum + cents, 0) / totals.length)
    : fixedCents;
  const split = balanceSplit(accounts, transactions);
  const savedCents = Math.max(0, split.savedCents);
  return {
    basis,
    monthsUsed: totals.length,
    monthlyCents,
    months,
    targetCents: monthlyCents * months,
    savedCents,
    hasSavingsAccount: split.hasSaved,
    coveredMonths: monthlyCents > 0 ? Math.floor((savedCents / monthlyCents) * 10) / 10 : null,
    missingCents: Math.max(0, monthlyCents * months - savedCents),
  };
}

// ---------- Ano: imposto de renda ----------
const DEDUCTIBLE = [
  {
    key: 'saude',
    label: 'Saúde',
    match: (name) => /^(saude|medic|plano de saude|dentista|consulta|exame|terapia|psic)/.test(name),
  },
  {
    key: 'educacao',
    label: 'Educação',
    match: (name) => /^(educacao|escola|faculdade|curso|mensalidade escolar)/.test(name),
  },
];

export function yearSummary(transactions, accounts, year) {
  const accountForId = (id) => accounts.find((account) => account.id === id);
  const inYear = (tx) => String(tx.date || '').startsWith(`${year}-`);
  const incomeByCategory = new Map();
  let incomeCents = 0;
  let expenseCents = 0;
  const deductible = DEDUCTIBLE.map((group) => ({ ...group, cents: 0, count: 0 }));
  for (const tx of transactions || []) {
    if (!inYear(tx)) continue;
    if (tx.type === 'in' && !isCreditAccount(accountForId(tx.accountId))) {
      incomeCents += tx.cents;
      const name = tx.category || 'Outros';
      incomeByCategory.set(name, (incomeByCategory.get(name) || 0) + tx.cents);
    } else if (tx.type === 'out') {
      expenseCents += tx.cents;
      const name = fold(tx.category);
      const group = deductible.find((item) => item.match(name));
      if (group) {
        group.cents += tx.cents;
        group.count += 1;
      }
    }
  }
  const yearEnd = `${year}-12-31`;
  const investments = (accounts || [])
    .filter((account) => account.type === 'investment' || account.type === 'savings')
    .map((account) => ({ account, cents: accountBalanceOn(account, transactions || [], yearEnd) }));
  return {
    year,
    incomeCents,
    expenseCents,
    incomeByCategory: [...incomeByCategory.entries()].sort((a, b) => b[1] - a[1]),
    deductible: deductible.map(({ key, label, cents, count }) => ({ key, label, cents, count })),
    investments,
  };
}

// ---------- MEI ----------
// O que a pessoa pode escolher acompanhar na conta MEI (fica em `account.mei`).
export const MEI_CONTROLS = [
  ['revenue', 'Teto de faturamento'],
  ['das', 'DAS mensal'],
  ['dasn', 'Declaração anual'],
  ['draws', 'Quanto tirei para mim'],
  ['expenses', 'Despesas da empresa'],
];
// Teto de faturamento do MEI em 2026: R$ 81 mil por ano (R$ 6.750 por mês no ano em que o CNPJ foi aberto).
export const MEI_YEAR_CAP_CENTS = 8100000;
// LC 238/2026: R$ 110 mil em 2027 e R$ 140 mil a partir de 2028.
export const meiCapCents = (year) => (year >= 2028 ? 14000000 : year === 2027 ? 11000000 : MEI_YEAR_CAP_CENTS);
export const isDasCharge = (tx) => /(^|\W)das(\W|$)/.test(fold(`${tx.desc || ''} ${tx.category || ''}`));

export function meiSummary(transactions, accounts, year, todayIso) {
  const business = (accounts || []).filter((account) => account.pj === true);
  const businessIds = new Set(business.map((account) => account.id));
  const inYear = (tx) => String(tx.date || '').startsWith(`${year}-`);
  let revenueCents = 0;
  let withdrawalsCents = 0;
  let businessExpensesCents = 0;
  const revenueByMonth = new Map();
  for (const tx of transactions || []) {
    if (!inYear(tx)) continue;
    if (tx.type === 'in' && businessIds.has(tx.accountId)) {
      revenueCents += tx.cents;
      const month = tx.date.slice(0, 7);
      revenueByMonth.set(month, (revenueByMonth.get(month) || 0) + tx.cents);
    } else if (tx.type === 'out' && businessIds.has(tx.accountId)) {
      businessExpensesCents += tx.cents;
    } else if (
      tx.type === 'tr' &&
      businessIds.has(tx.accountId) &&
      !businessIds.has(tx.toAccountId) &&
      !isCreditAccount(accounts.find((account) => account.id === tx.toAccountId))
    ) {
      withdrawalsCents += tx.cents;
    }
  }
  const currentYear = String(todayIso).slice(0, 4) === String(year);
  const monthsLeft = currentYear ? 12 - Number(todayIso.slice(5, 7)) + 1 : 0;
  const cap = meiCapCents(Number(year));
  const roomCents = Math.max(0, cap - revenueCents);
  const month = String(todayIso).slice(0, 7);
  const dasThisMonth = (transactions || []).filter(
    (tx) => tx.type === 'out' && String(tx.date || '').startsWith(month) && isDasCharge(tx),
  );
  const dasDueDate = `${month}-20`;
  const dasPaid = dasThisMonth.length > 0 && dasThisMonth.every(isPaid);
  return {
    hasBusinessAccount: business.length > 0,
    businessAccounts: business,
    revenueCents,
    revenueByMonth: [...revenueByMonth.entries()].sort(),
    capCents: cap,
    percent: Math.round((revenueCents / cap) * 100),
    roomCents,
    perMonthRoomCents: monthsLeft ? Math.floor(roomCents / monthsLeft) : null,
    overCap: revenueCents > cap,
    // Até 20% acima do teto, o MEI paga a diferença e vira microempresa no ano seguinte.
    overTolerance: revenueCents > cap * 1.2,
    withdrawalsCents,
    businessExpensesCents,
    das: currentYear
      ? {
          dueDate: dasDueDate,
          registered: dasThisMonth.length > 0,
          paid: dasPaid,
          late: !dasPaid && todayIso > dasDueDate,
        }
      : null,
  };
}
