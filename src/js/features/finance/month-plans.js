// Finanças em duas partes (Mês e Planos): regras puras de orçamento total, parcelas e gastos que parecem fixos.

const normDesc = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/#[\p{L}\p{N}_-]+/gu, '')
    .replace(/\s*\(\d+\/\d+\)\s*$/, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

export const fixedKey = normDesc;

const shiftMonth = (ym, offset) => {
  const [year, month] = ym.split('-').map(Number);
  const date = new Date(year, month - 1 + offset, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};

// "Parcela 3 de 10" para a linha do lançamento.
export function installmentLabel(summary) {
  if (!summary || !summary.installments?.length || summary.selectedIndex < 0) return '';
  return `Parcela ${summary.selectedIndex + 1} de ${summary.installments.length}`;
}

// Orçamento total do mês: quanto foi, quanto falta e se passou.
export function totalBudgetStatus(spentCents, budgetCents) {
  const budget = Number.isSafeInteger(budgetCents) && budgetCents > 0 ? budgetCents : 0;
  const spent = Math.max(0, Number(spentCents) || 0);
  if (!budget) return null;
  return {
    budget,
    spent,
    remaining: Math.max(0, budget - spent),
    over: Math.max(0, spent - budget),
    ratio: spent / budget,
    passed: spent > budget,
  };
}

export const MAX_FINANCE_BUDGET_CENTS = 100_000_000_00;
export function normalizeMonthBudgetCents(value) {
  return Number.isSafeInteger(value) && value > 0 && value <= MAX_FINANCE_BUDGET_CENTS ? value : null;
}

export const MAX_NOT_FIXED = 200;
export function normalizeNotFixedKeys(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((key) => typeof key === 'string' && key.length > 0 && key.length <= 120))].slice(
    -MAX_NOT_FIXED,
  );
}

// Gastos que se repetem: mesmo nome, nos três últimos meses fechados ou no atual, valor parecido (até 10% de
// diferença), sem conta fixa ligada e que a pessoa não marcou como "Não é fixo". Precisa de dois meses seguidos.
export function fixedCandidates(transactions, { recurring = [], notFixed = [], todayIso, limit = 3 } = {}) {
  const month = String(todayIso || '').slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(month)) return [];
  const windowStart = shiftMonth(month, -3);
  const ignored = new Set(notFixed);
  const recurringKeys = new Set(recurring.map((item) => `${item.type}|${normDesc(item.desc)}`));
  const groups = new Map();
  for (const tx of transactions || []) {
    if (tx.type !== 'out' || tx.recId || tx.groupId || tx.invoiceInstallment) continue;
    const ym = String(tx.date || '').slice(0, 7);
    if (ym < windowStart || ym > month || !Number.isSafeInteger(tx.cents) || tx.cents <= 0) continue;
    const key = normDesc(tx.desc);
    if (key.length < 3 || ignored.has(key) || recurringKeys.has(`out|${key}`)) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(tx);
  }
  const result = [];
  for (const [key, list] of groups) {
    const byMonth = new Map();
    for (const tx of list) {
      const ym = tx.date.slice(0, 7);
      const current = byMonth.get(ym);
      if (!current || tx.date > current.date) byMonth.set(ym, tx);
    }
    const months = [...byMonth.keys()].sort();
    const consecutive = months.some((ym, index) => index > 0 && shiftMonth(months[index - 1], 1) === ym);
    if (months.length < 2 || !consecutive) continue;
    const items = months.map((ym) => byMonth.get(ym));
    const latest = items[items.length - 1];
    const similar = items.every((tx) => Math.abs(tx.cents - latest.cents) <= Math.max(100, latest.cents * 0.1));
    if (!similar) continue;
    result.push({
      key,
      latestId: latest.id,
      desc: String(latest.desc || '').trim(),
      cents: latest.cents,
      day: Number(latest.date.slice(8, 10)),
      category: latest.category,
      accountId: latest.accountId,
      months: months.length,
    });
  }
  return result.sort((a, b) => b.months - a.months || b.cents - a.cents).slice(0, limit);
}

// Categoria do lançamento mais recente com o mesmo nome: "como da última vez" (e aprende quando a pessoa troca).
export function lastCategoryFor(transactions, desc, kind) {
  const key = normDesc(desc);
  if (key.length < 2) return '';
  let best = null;
  for (const tx of transactions || []) {
    if (tx.type !== kind || !tx.category || normDesc(tx.desc) !== key) continue;
    const stamp = `${tx.date || ''}|${String(tx.createdAt || 0).padStart(15, '0')}`;
    if (!best || stamp > best.stamp) best = { stamp, category: tx.category };
  }
  return best ? best.category : '';
}
