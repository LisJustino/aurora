import assert from "node:assert/strict";
import {
  anticipationValue,
  cashOrInstallments,
  formatPercent,
  impliedMonthlyRate,
  invoicePlanCost,
  parsePercent,
  revolvingCost,
  yearlyRate,
} from "../src/js/features/finance/simulations.js";
import {
  bestPurchaseDay,
  futureLimitByMonth,
  isDasCharge,
  meiSummary,
  subscriptionSummary,
  yearSummary,
} from "../src/js/features/finance/insights.js";
import { pk, shiftMonth } from "../src/js/utils/dates.js";

const near = (actual, expected, tolerance, message) =>
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${message}: ${actual} vs ${expected}`,
  );

// ---------- Porcentagens ----------
assert.equal(parsePercent("1,5"), 0.015);
assert.equal(parsePercent("12.4%"), 0.124);
assert.equal(parsePercent(""), null);
assert.equal(parsePercent("abc"), null);
assert.equal(formatPercent(0.0123), "1,23%");
near(yearlyRate(0.01), 0.1268, 0.0001, "1% ao mês dá cerca de 12,68% ao ano");

// ---------- Taxa embutida ----------
// R$ 1.000 em 12x de R$ 100 → cerca de 2,92% ao mês.
near(
  impliedMonthlyRate(100000, 10000, 12),
  0.02923,
  0.0001,
  "taxa de 12x de 100 sobre 1.000",
);
assert.equal(
  impliedMonthlyRate(120000, 10000, 12),
  0,
  "sem juros quando as parcelas somam o valor",
);

// ---------- Parcelar a fatura ----------
const plan = invoicePlanCost({
  invoiceCents: 200000,
  downCents: 20000,
  installmentCents: 20000,
  count: 12,
});
assert.equal(plan.financedCents, 180000);
assert.equal(plan.totalCents, 260000);
assert.equal(plan.interestCents, 60000);
near(plan.monthlyRate, 0.0473, 0.0005, "custo ao mês do parcelamento");
assert.ok(plan.yearlyRate > plan.monthlyRate * 12, "ao ano é juro composto");
assert.equal(
  invoicePlanCost({
    invoiceCents: 1000,
    downCents: 1000,
    installmentCents: 100,
    count: 3,
  }),
  null,
);

// ---------- Rotativo ----------
const revolving = revolvingCost({
  invoiceCents: 100000,
  paidCents: 30000,
  monthlyRate: 0.15,
});
assert.equal(revolving.leftCents, 70000);
assert.equal(revolving.interestCents, 10500);
assert.equal(revolving.nextCents, 80500);
assert.equal(revolving.capCents, 140000, "pela lei a dívida no máximo dobra");
assert.equal(
  revolvingCost({ invoiceCents: 100000, paidCents: 100000, monthlyRate: 0.15 })
    .leftCents,
  0,
);

// ---------- Antecipar parcelas ----------
const early = anticipationValue({
  installmentCents: 10000,
  count: 6,
  payNowCents: 54000,
  savingsRate: 0.01,
});
assert.equal(early.discountCents, 6000);
assert.equal(
  early.worth,
  "yes",
  "desconto de 10% em 6 meses rende mais que 1% ao mês",
);
const smallDiscount = anticipationValue({
  installmentCents: 10000,
  count: 6,
  payNowCents: 59500,
  savingsRate: 0.01,
});
assert.equal(
  smallDiscount.worth,
  "no",
  "desconto pequeno não vale tirar o dinheiro da aplicação",
);
assert.equal(
  anticipationValue({ installmentCents: 10000, count: 6, savingsRate: 0.01 })
    .worth,
  "no-discount",
);

// ---------- À vista ou parcelado ----------
const cash = cashOrInstallments({
  cashCents: 90000,
  installmentCents: 10000,
  count: 10,
  savingsRate: 0.01,
});
assert.equal(
  cash.best,
  "cash",
  "10% de desconto à vista ganha de 10x sem juros com 1% de rendimento",
);
assert.equal(cash.extraCents, 10000);
const noDiscount = cashOrInstallments({
  cashCents: 100000,
  installmentCents: 10000,
  count: 10,
  savingsRate: 0.01,
});
assert.equal(
  noDiscount.best,
  "installments",
  "sem desconto, parcelar sem juros e deixar rendendo é melhor",
);
assert.equal(noDiscount.embeddedRate, 0);

// ---------- Cartão: limite mês a mês e melhor dia ----------
const card = {
  id: "card",
  type: "credit",
  limitCents: 300000,
  closingDay: 20,
  dueDay: 27,
};
const tx = ["2026-12-04", "2027-01-04", "2027-02-04"].map((date, index) => ({
  id: `p${index}`,
  type: "out",
  accountId: "card",
  cents: 10000,
  date,
  groupId: "g",
}));
const helpers = { shiftMonth, parseDate: pk };
const rows = futureLimitByMonth({ tx }, card, "2026-12-04", helpers);
assert.deepEqual(
  rows.map((row) => [row.month, row.cents, row.freeAfterCents]),
  [
    ["2026-12", 10000, 280000],
    ["2027-01", 10000, 290000],
    ["2027-02", 10000, 300000],
  ],
);
assert.deepEqual(
  futureLimitByMonth({ tx: tx.slice(0, 1) }, card, "2026-12-04", helpers),
  [],
  "só o mês aberto",
);
const best = bestPurchaseDay(card, "2026-12-22", helpers);
assert.equal(best.bestDay, 21);
assert.equal(best.todayInvoiceMonth, "2027-01");
assert.equal(best.goodTimeNow, true);
assert.equal(bestPurchaseDay(card, "2026-12-10", helpers).goodTimeNow, false);

// ---------- Assinaturas ----------
const recurring = [
  {
    id: "r1",
    type: "out",
    cents: 5590,
    category: "Assinaturas > Streaming",
    desc: "Filmes",
  },
  {
    id: "r2",
    type: "out",
    cents: 150000,
    category: "Moradia",
    desc: "Aluguel",
  },
  { id: "r3", type: "out", cents: 2000, category: "Assinaturas", paused: true },
];
const charges = [
  { recId: "r1", type: "out", cents: 4590, date: "2026-10-05" },
  { recId: "r1", type: "out", cents: 5590, date: "2026-11-05" },
];
const subs = subscriptionSummary(recurring, charges, "2026-12-01");
assert.deepEqual(
  subs.items.map((item) => item.id),
  ["r1"],
);
assert.equal(subs.yearlyCents, 5590 * 12);
assert.equal(subs.fixedCount, 2);
assert.equal(subs.increases.length, 1);
assert.equal(subs.increases[0].fromCents, 4590);

// ---------- Ano e imposto de renda ----------
const accounts = [
  { id: "cc", type: "checking", initialCents: 0 },
  { id: "pj", type: "checking", initialCents: 0, pj: true },
];
const yearTx = [
  {
    type: "in",
    accountId: "cc",
    cents: 500000,
    date: "2026-03-05",
    category: "Salário",
  },
  {
    type: "out",
    accountId: "cc",
    cents: 30000,
    date: "2026-04-10",
    category: "Saúde > Dentista",
  },
  {
    type: "out",
    accountId: "cc",
    cents: 80000,
    date: "2026-05-10",
    category: "Educação",
  },
  {
    type: "out",
    accountId: "cc",
    cents: 10000,
    date: "2025-05-10",
    category: "Saúde",
  },
];
const year = yearSummary(yearTx, accounts, 2026);
assert.equal(year.incomeCents, 500000);
assert.deepEqual(
  year.deductible.map((group) => group.cents),
  [30000, 80000],
);

// ---------- MEI ----------
assert.equal(isDasCharge({ desc: "DAS MEI" }), true);
assert.equal(
  isDasCharge({ desc: "Padaria das Flores" }),
  true,
  'a palavra "das" sozinha também conta',
);
assert.equal(isDasCharge({ desc: "Mudanças" }), false);
const meiTx = [
  { type: "in", accountId: "pj", cents: 4050000, date: "2026-06-10" },
  { type: "in", accountId: "cc", cents: 999999, date: "2026-06-10" },
  {
    type: "tr",
    accountId: "pj",
    toAccountId: "cc",
    cents: 300000,
    date: "2026-07-01",
  },
  {
    type: "out",
    accountId: "pj",
    cents: 8500,
    date: "2026-12-15",
    desc: "DAS MEI",
    paid: true,
  },
];
const mei = meiSummary(meiTx, accounts, 2026, "2026-12-22");
assert.equal(
  mei.revenueCents,
  4050000,
  "só entradas na conta PJ contam como faturamento",
);
assert.equal(mei.percent, 50);
assert.equal(mei.withdrawalsCents, 300000);
assert.equal(mei.perMonthRoomCents, 4050000);
assert.equal(mei.das.paid, true);
assert.equal(mei.das.late, false, "DAS pago não fica atrasado");
assert.equal(meiSummary([], accounts, 2026, "2026-12-22").das.late, true);
assert.equal(meiSummary(meiTx, accounts, 2025, "2026-12-22").das, null);

console.log("finance-tools-check ok");
