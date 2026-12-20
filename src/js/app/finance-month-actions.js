// Finanças: ações do orçamento total do mês e de "Virar fixo" / "Não é fixo".
import { newId } from '../utils/ids.js';
import { parseMoney } from '../utils/currency.js';
import { normalizeMonthBudgetCents } from '../features/finance/month-plans.js';
import { genRecurring, recList } from './finance-extras.js';
import { commit, saveSlicesWithRollback, snapshotSlices } from './persistence.js';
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
  'fixed-accept': (el) => {
    const latest = S.finance.tx.find((tx) => tx.id === el.dataset.id);
    if (!latest || latest.recId) return;
    const recurrence = {
      id: newId(),
      type: 'out',
      accountId: latest.accountId,
      category: latest.category,
      desc: latest.desc,
      cents: latest.cents,
      day: Number(latest.date.slice(8, 10)),
      startYM: latest.date.slice(0, 7),
      lastYM: latest.date.slice(0, 7),
      firstPaid: latest.paid !== false,
    };
    recList().push(recurrence);
    // O lançamento deste mês passa a ser o primeiro do fixo; os próximos meses entram sozinhos.
    latest.recId = recurrence.id;
    genRecurring();
    commit('finance');
    toast(`“${latest.desc}” virou fixo, todo dia ${recurrence.day}.`, 'success');
  },
  'fixed-decline': (el) => {
    const key = String(el.dataset.key || '');
    if (!key) return;
    const snapshot = snapshotSlices(['settings']);
    const list = S.settings.prefs.financeNotFixed || [];
    S.settings.prefs.financeNotFixed = [...list.filter((item) => item !== key), key].slice(-200);
    if (!saveSlicesWithRollback(['settings'], snapshot, true, 'a resposta sobre o fixo')) return;
    toast('Certo, não pergunto mais sobre esse gasto.', 'info');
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
