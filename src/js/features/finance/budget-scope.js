// Limite de uma categoria principal que também conta as subcategorias ("Alimentação" soma "Alimentação > Mercado").
// A escolha é de cada limite e fica em financeBudgetSettings, sem mudança no banco.
const SEPARATOR = ' > ';
export const parentCategory = (category) => String(category || '').split(SEPARATOR)[0];
export const isSubcategory = (category) => String(category || '').includes(SEPARATOR);

export function budgetIncludesSubs(settings, category) {
  return Boolean(
    settings && !isSubcategory(category) && Object.hasOwn(settings, category) && settings[category]?.subs === true,
  );
}
export const budgetCovers = (settings, budgetCategory, category) =>
  category === budgetCategory ||
  (parentCategory(category) === budgetCategory && budgetIncludesSubs(settings, budgetCategory));

// totals: pares [categoria, centavos], como em byCategory().
export function budgetSpent(totals, settings, category) {
  let cents = 0;
  for (const [name, value] of totals) if (budgetCovers(settings, category, name)) cents += value;
  return cents;
}
const hasLimit = (budgets, category) => Object.hasOwn(budgets || {}, category) && budgets[category]?.cents > 0;
const coveredByParent = (budgets, settings, category) =>
  isSubcategory(category) &&
  hasLimit(budgets, parentCategory(category)) &&
  budgetIncludesSubs(settings, parentCategory(category));

// Limites que entram na soma do mês. O de uma subcategoria já está dentro do da principal quando ela a inclui.
export const countedBudgets = (budgets, settings) =>
  Object.entries(budgets || {}).filter(
    ([category, budget]) => budget?.cents > 0 && !coveredByParent(budgets, settings, category),
  );
// Junta na principal os gastos das subcategorias que o limite dela inclui.
export function groupBudgetTotals(totals, budgets, settings) {
  const grouped = new Map();
  for (const [name, cents] of totals) {
    const key = coveredByParent(budgets, settings, name) ? parentCategory(name) : name;
    grouped.set(key, (grouped.get(key) || 0) + cents);
  }
  return [...grouped.entries()].sort((a, b) => b[1] - a[1]);
}
