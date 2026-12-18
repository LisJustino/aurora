// Contas de juros das simulações de Finanças: parcelar a fatura, rotativo, antecipar parcelas e à vista ou parcelado.
// Tudo é calculado na hora, a partir do que a pessoa digita; nada aqui é guardado.

export const MAX_RATE = 5; // 500% ao mês: acima disso a conta não faz sentido

// "1,5" ou "1.5" viram 0,015. Vazio ou inválido vira null.
export function parsePercent(value) {
  const text = String(value ?? '')
    .trim()
    .replace('%', '')
    .replace(/\s/g, '');
  if (!text) return null;
  const normalized = text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text;
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  const number = Number(normalized);
  return Number.isFinite(number) && number >= 0 && number <= MAX_RATE * 100 ? number / 100 : null;
}

export function formatPercent(rate, digits = 2) {
  if (!Number.isFinite(rate)) return '';
  const value = Math.round(rate * 100 * 10 ** digits) / 10 ** digits;
  return `${value.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: digits })}%`;
}

// Valor de hoje de uma série de parcelas iguais, pagas a cada mês a partir do mês 1.
export function presentValue(paymentCents, count, rate) {
  if (!(count > 0)) return 0;
  if (!rate) return paymentCents * count;
  return (paymentCents * (1 - (1 + rate) ** -count)) / rate;
}

// Taxa ao mês que faz as parcelas valerem hoje o mesmo que o valor à vista (a "taxa embutida").
// Retorna 0 quando as parcelas somam o valor à vista ou menos.
export function impliedMonthlyRate(valueTodayCents, paymentCents, count) {
  if (!(valueTodayCents > 0) || !(paymentCents > 0) || !Number.isInteger(count) || count < 1) return null;
  if (paymentCents * count <= valueTodayCents) return 0;
  let low = 0;
  let high = MAX_RATE;
  if (presentValue(paymentCents, count, high) > valueTodayCents) return null;
  for (let step = 0; step < 200; step++) {
    const mid = (low + high) / 2;
    if (presentValue(paymentCents, count, mid) > valueTodayCents) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

export const yearlyRate = (monthly) => (monthly == null ? null : (1 + monthly) ** 12 - 1);

// Parcelar a fatura: quanto custa no total e quanto isso dá por mês e por ano (o custo efetivo, o "CET").
export function invoicePlanCost({ invoiceCents, downCents = 0, installmentCents, count }) {
  if (!(invoiceCents > 0) || !(installmentCents > 0) || !Number.isInteger(count) || count < 1 || count > 60)
    return null;
  const down = Math.max(0, downCents || 0);
  if (down >= invoiceCents) return null;
  const financedCents = invoiceCents - down;
  const totalCents = down + installmentCents * count;
  const monthly = impliedMonthlyRate(financedCents, installmentCents, count);
  if (monthly == null) return null;
  return {
    financedCents,
    totalCents,
    interestCents: Math.max(0, totalCents - invoiceCents),
    monthlyRate: monthly,
    yearlyRate: yearlyRate(monthly),
  };
}

// Rotativo: o que não foi pago cresce com os juros do mês. Por lei, os juros e encargos do rotativo
// não podem passar do valor da dívida (Lei 14.690/2023), então a dívida no máximo dobra.
export function revolvingCost({ invoiceCents, paidCents, monthlyRate }) {
  if (!(invoiceCents > 0) || !Number.isSafeInteger(paidCents) || paidCents < 0 || monthlyRate == null) return null;
  const leftCents = Math.max(0, invoiceCents - paidCents);
  if (!leftCents)
    return { leftCents: 0, nextCents: 0, interestCents: 0, capCents: 0, yearlyRate: yearlyRate(monthlyRate) };
  const interestCents = Math.round(leftCents * monthlyRate);
  return {
    leftCents,
    interestCents,
    nextCents: leftCents + interestCents,
    capCents: leftCents * 2,
    yearlyRate: yearlyRate(monthlyRate),
  };
}

// Antecipar parcelas: o desconto e quanto ele "rende" ao mês, comparado ao rendimento do dinheiro.
export function anticipationValue({ installmentCents, count, payNowCents, savingsRate }) {
  if (!(installmentCents > 0) || !Number.isInteger(count) || count < 1 || count > 60) return null;
  const totalCents = installmentCents * count;
  const payNow = payNowCents > 0 ? payNowCents : totalCents;
  const discountCents = Math.max(0, totalCents - payNow);
  const earnedRate = discountCents > 0 ? impliedMonthlyRate(payNow, installmentCents, count) : 0;
  const worth = discountCents <= 0 ? 'no-discount' : savingsRate == null || earnedRate > savingsRate ? 'yes' : 'no';
  return {
    totalCents,
    payNowCents: payNow,
    discountCents,
    discountRate: totalCents ? discountCents / totalCents : 0,
    earnedRate,
    worth,
    keepInvestedCents: savingsRate == null ? null : Math.round(presentValue(installmentCents, count, savingsRate)),
  };
}

// À vista com desconto ou parcelado: o parcelado vale hoje o que as parcelas valem com o dinheiro rendendo.
export function cashOrInstallments({ cashCents, installmentCents, count, savingsRate }) {
  if (!(cashCents > 0) || !(installmentCents > 0) || !Number.isInteger(count) || count < 1 || count > 60) return null;
  const totalCents = installmentCents * count;
  const embeddedRate = impliedMonthlyRate(cashCents, installmentCents, count);
  const rate = savingsRate ?? 0;
  const installmentsTodayCents = Math.round(presentValue(installmentCents, count, rate));
  const differenceCents = installmentsTodayCents - cashCents;
  return {
    totalCents,
    extraCents: totalCents - cashCents,
    embeddedRate,
    installmentsTodayCents,
    best: differenceCents > 0 ? 'cash' : differenceCents < 0 ? 'installments' : 'same',
    advantageCents: Math.abs(differenceCents),
  };
}
