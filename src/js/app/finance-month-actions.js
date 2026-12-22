// Finanças: ações do orçamento total do mês e de "Virar fixo" / "Não é fixo".
import { parseMoney } from '../utils/currency.js';
import { normalizeMonthBudgetCents } from '../features/finance/month-plans.js';
import { saveSlicesWithRollback, snapshotSlices } from './persistence.js';
import { brl } from './shell.js';
import { requestRender as render, S, showToast as toast, ui } from './state.js';

export const FINANCE_MONTH_ACTIONS = {
  'month-budget-edit': () => {
    ui.finMonthBudgetEditing = true;
    render();
    requestAnimationFrame(() => document.getElementById('finance-month-budget-input')?.focus());
  },
  'month-budget-clear': () => {
    const snapshot = snapshotSlices(['settings']);
    S.settings.prefs.financeMonthBudgetCents = null;
    ui.finMonthBudgetEditing = false;
    if (!saveSlicesWithRollback(['settings'], snapshot, true, 'o orçamento do mês')) return;
    toast('Orçamento do mês tirado.', 'info');
  },
};

export const FINANCE_MONTH_FORMS = {
  'finance-month-budget': (form, data) => {
    const cents = normalizeMonthBudgetCents(parseMoney(data.get('amount')));
    if (!cents) return toast('Escreva um valor maior que zero, por exemplo 3.000,00.', 'warning');
    const snapshot = snapshotSlices(['settings']);
    S.settings.prefs.financeMonthBudgetCents = cents;
    ui.finMonthBudgetEditing = false;
    if (!saveSlicesWithRollback(['settings'], snapshot, true, 'o orçamento do mês')) return;
    toast(`Orçamento do mês: ${brl(cents)}.`, 'success');
  },
};
