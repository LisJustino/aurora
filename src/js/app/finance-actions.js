// Registra as ações e os formulários de Finanças, agrupados por assunto.
import { registerFinanceNavigationActions } from './finance-actions-navigation.js';
import { registerFinanceTransactionActions } from './finance-actions-transactions.js';
import { registerFinanceAccountActions } from './finance-actions-accounts.js';
import { registerFinanceBudgetActions } from './finance-actions-budgets.js';
import { registerFinanceForms } from './finance-forms.js';
import { FINANCE_MONTH_ACTIONS, FINANCE_MONTH_FORMS } from './finance-month-actions.js';
import { ACTIONS } from './actions.js';
import { FORMS } from './forms.js';

export function registerFinanceActions() {
  registerFinanceNavigationActions();
  registerFinanceTransactionActions();
  registerFinanceAccountActions();
  registerFinanceBudgetActions();
  registerFinanceForms();
  Object.assign(ACTIONS, FINANCE_MONTH_ACTIONS);
  Object.assign(FORMS, FINANCE_MONTH_FORMS);
}
