import assert from 'node:assert/strict';
import {
  accountBalance,
  balanceSplit,
  cardInfo,
  cardInvoice,
  creditPurchaseLimitImpact,
  dailyBudgetRoom,
  goalMonthlyPlan,
  invoiceDueDate,
  savingsRatePercent,
  signedAmount,
} from '../src/js/features/finance/calculations.js';

const shiftMonth = (month, delta) => {
  const [year, monthNumber] = month.split('-').map(Number);
  const date = new Date(year, monthNumber - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};
const parseDate = (value) => {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
};
const out = (id, date, cents, category, accountId = 'main', extra = {}) => ({
  id, type: 'out', date, cents, category, accountId, ...extra,
});

// gasto diário dentro dos limites
const tx = [
  out('1', '2026-11-03', 30000, 'Mercado'),
  out('2', '2026-11-10', 10000, 'Lazer'),
  out('3', '2026-11-25', 5000, 'Mercado'),
  out('4', '2026-11-12', 99999, 'Sem limite'),
];
const budgets = { Mercado: { cents: 80000 }, Lazer: { cents: 20000 }, Zero: { cents: 0 } };
const room = dailyBudgetRoom(budgets, tx, '2026-11', '2026-11-21');
assert.equal(room.hasLimits, true);
assert.equal(room.limitCents, 100000);
assert.equal(room.spentCents, 45000);
assert.equal(room.remainingCents, 55000);
assert.equal(room.daysLeft, 10);
assert.equal(room.perDayCents, 5500);
assert.equal(dailyBudgetRoom({}, tx, '2026-11', '2026-11-21').hasLimits, false);
const over = dailyBudgetRoom({ Mercado: { cents: 20000 } }, tx, '2026-11', '2026-11-21');
assert.equal(over.perDayCents, 0);
assert.equal(over.overCents, 15000);
assert.equal(dailyBudgetRoom(budgets, tx, '2026-10', '2026-11-21').daysLeft, 0);

// meta com valor mensal
assert.deepEqual(goalMonthlyPlan({ targetCents: 1000 }, 1000, '2026-11-21'),
  { remainingCents: 0, complete: true, months: 0, perMonthCents: 0, overdue: false });
assert.equal(goalMonthlyPlan({ targetCents: 120000, deadline: '2027-05-21' }, 0, '2026-11-21').months, 6);
assert.equal(goalMonthlyPlan({ targetCents: 120000, deadline: '2027-05-21' }, 0, '2026-11-21').perMonthCents, 20000);
assert.equal(goalMonthlyPlan({ targetCents: 100000, deadline: '2026-12-01' }, 0, '2026-11-21').months, 1);
assert.equal(goalMonthlyPlan({ targetCents: 100000, deadline: '2026-11-01' }, 40000, '2026-11-21').overdue, true);
assert.equal(goalMonthlyPlan({ targetCents: 100000 }, 40000, '2026-11-21').perMonthCents, null);
assert.equal(goalMonthlyPlan({ targetCents: 100000, deadline: '2027-01-10' }, 1, '2026-11-21').perMonthCents, 50000);

// saldo disponível x guardado e taxa de poupança
const accounts = [
  { id: 'main', type: 'checking', initialCents: 100000 },
  { id: 'reserve', type: 'savings', initialCents: 50000 },
  { id: 'fund', type: 'investment', initialCents: 25000 },
  { id: 'card', type: 'credit', initialCents: 0 },
];
assert.deepEqual(balanceSplit(accounts, []), { hasSaved: true, savedCents: 75000, availableCents: 100000 });
assert.equal(balanceSplit(accounts.slice(0, 1), []).hasSaved, false);
assert.equal(savingsRatePercent(100000, 80000), 20);
assert.equal(savingsRatePercent(100000, 120000), -20);
assert.equal(savingsRatePercent(0, 500), null);

// faturas por mês: fecha dia 20, vence dia 28
const card = { id: 'card', type: 'credit', closingDay: 20, dueDay: 28 };
const cardTx = [
  out('a', '2026-10-21', 1000, 'Compras', 'card'),
  out('b', '2026-11-20', 2000, 'Compras', 'card', { groupId: 'g' }),
  out('c', '2026-11-21', 4000, 'Compras', 'card'),
  out('d', '2026-11-05', 8000, 'Compras', 'main'),
];
const helpers = { shiftMonth, parseDate };
const november = cardInvoice({ tx: cardTx }, card, '2026-11', helpers);
assert.equal(november.total, 3000);
assert.deepEqual(november.purchases.map((item) => item.id), ['b', 'a']);
assert.equal(november.closingDate, '2026-11-20');
assert.equal(november.dueDate, '2026-11-28');
assert.equal(november.installmentCount, 1);
assert.equal(cardInvoice({ tx: cardTx }, card, '2026-12', helpers).total, 4000);
assert.equal(invoiceDueDate({ closingDay: 25, dueDay: 5 }, '2026-11', shiftMonth), '2026-12-05');
assert.equal(invoiceDueDate({ dueDay: 31 }, '2026-02', shiftMonth), '2026-02-28');
assert.equal(invoiceDueDate({ closingDay: 10 }, '2026-02', shiftMonth), null);
assert.equal(cardInvoice({ tx: [] }, { id: 'x', closingDay: 31 }, '2026-02', helpers).closingDate, '2026-02-28');

// cardInfo continua apontando para o ciclo atual
const info = cardInfo({ tx: cardTx }, card, '2026-11-25', { shiftMonth, parseDate, accountBalance: () => -7000 });
assert.equal(info.ym, '2026-12');
assert.equal(info.total, 4000);
assert.equal(info.due, '2026-12-28');
assert.equal(info.used, 7000);

// fatura parcelada com juros debita principal + juros da conta, mas credita apenas o principal no cartão
const checkingAccount = { id: 'main', type: 'checking', initialCents: 200000 };
const creditAccount = { id: 'card', type: 'credit', initialCents: 0, closingDay: 20, dueDay: 28 };
const invoiceInstallmentTx = [
  out('purchase', '2026-11-10', 100000, 'Compras', 'card'),
  {
    id: 'inv-1',
    type: 'tr',
    accountId: 'main',
    toAccountId: 'card',
    cents: 55000,
    interestCents: 5000,
    date: '2026-12-28',
    paid: true,
    invoiceInstallment: true,
  },
  {
    id: 'inv-2',
    type: 'tr',
    accountId: 'main',
    toAccountId: 'card',
    cents: 55000,
    interestCents: 5000,
    date: '2027-01-28',
    paid: true,
    invoiceInstallment: true,
  },
];
assert.equal(signedAmount(invoiceInstallmentTx[1], 'main'), -55000);
assert.equal(signedAmount(invoiceInstallmentTx[1], 'card'), 50000);
assert.equal(accountBalance(checkingAccount, invoiceInstallmentTx), 90000);
assert.equal(accountBalance(creditAccount, invoiceInstallmentTx), 0);

// limite do cartão em compras parceladas: compromete total restante no limite e libera conforme cada fatura é paga
const limitCard = { id: 'nubank', type: 'credit', initialCents: 0, limitCents: 300000, closingDay: 20, dueDay: 28 };
const parcelTx = [
  out('p1', '2026-12-04', 10000, 'Compras', 'nubank', { groupId: 'g1' }),
  out('p2', '2027-01-04', 10000, 'Compras', 'nubank', { groupId: 'g1' }),
  out('p3', '2027-02-04', 10000, 'Compras', 'nubank', { groupId: 'g1' }),
  out('p4', '2027-03-04', 10000, 'Compras', 'nubank', { groupId: 'g1' }),
  out('av', '2026-12-05', 5000, 'Alimentação', 'nubank'),
];
const cardHelpers = { shiftMonth, parseDate, accountBalance: (a) => accountBalance(a, parcelTx) };
const beforePay = cardInfo({ tx: parcelTx }, limitCard, '2026-12-06', cardHelpers);
assert.equal(beforePay.total, 15000);
assert.equal(beforePay.used, 45000);
assert.equal(beforePay.currentDueCents, 15000);
assert.equal(beforePay.futureCommittedCents, 30000);
assert.equal(beforePay.futureCount, 3);
assert.equal(beforePay.avail, 255000);
assert.equal(beforePay.overLimitCents, 0);

// pagar a fatura de dezembro (R$ 150) quita o ciclo atual e libera R$ 150 no limite, mantendo R$ 300 das 3 parcelas futuras
const paidParcelTx = [
  ...parcelTx,
  { id: 'pay-dec', type: 'tr', accountId: 'main', toAccountId: 'nubank', cents: 15000, date: '2026-12-28', paid: true },
];
const afterPay = cardInfo({ tx: paidParcelTx }, limitCard, '2026-12-18', {
  shiftMonth,
  parseDate,
  accountBalance: (a) => accountBalance(a, paidParcelTx),
});
assert.equal(afterPay.ym, '2026-12');
assert.equal(afterPay.currentDueCents, 0);
assert.equal(afterPay.futureCommittedCents, 30000);
assert.equal(afterPay.used, 30000);
assert.equal(afterPay.avail, 270000);
// após o fechamento (dia 28), o ciclo vira 2027-01 e a parcela 2/4 entra no ciclo atual
const afterClose = cardInfo({ tx: paidParcelTx }, limitCard, '2026-12-28', {
  shiftMonth,
  parseDate,
  accountBalance: (a) => accountBalance(a, paidParcelTx),
});
assert.equal(afterClose.ym, '2027-01');
assert.equal(afterClose.currentDueCents, 10000);
assert.equal(afterClose.futureCommittedCents, 20000);
assert.equal(afterClose.avail, 270000);
const decInvoicePaid = cardInvoice({ tx: paidParcelTx }, limitCard, '2026-12', helpers);
assert.equal(decInvoicePaid.paidCents, 15000);
assert.equal(decInvoicePaid.remainingCents, 0);
const janInvoiceUnpaid = cardInvoice({ tx: paidParcelTx }, limitCard, '2027-01', helpers);
assert.equal(janInvoiceUnpaid.paidCents, 0);
assert.equal(janInvoiceUnpaid.remainingCents, 10000);

// impacto ao parcelar uma compra acima do limite disponível (3/10 de R$ 400/parcela = 8 parcelas = R$ 3.200)
const impact = creditPurchaseLimitImpact(limitCard, afterPay, {
  amountCents: 40000,
  repeat: 'parcel',
  times: 10,
  currentInstallment: 3,
  amountMode: 'installment',
  date: '2026-12-22',
  shiftMonth,
  parseDate,
});
assert.equal(impact.installmentsToCreate, 8);
assert.equal(impact.committedCents, 320000);
assert.equal(impact.firstInvoiceMonth, '2027-01');
assert.equal(impact.exceedsLimit, true);
assert.equal(impact.overLimitCents, 50000);
assert.equal(impact.nextAvailCents, 0);

console.log('finance-planning-check: ok');
