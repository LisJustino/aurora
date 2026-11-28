import { areaPageTitle, gate } from './shell.js';
import { financePrivacyNotice, renderFinanceView, S, ui } from './state.js';
import { finSectionPicker } from './finance-view-parts.js';
import { finResumo } from './finance-view-summary.js';
import { finLanc } from './finance-view-transactions.js';
import { finContasCartoes } from './finance-view-accounts.js';
import { finPlanejamento } from './finance-view-planning.js';
import { finRel } from './finance-view-reports.js';

// Finanças (contas, cartões, lançamentos, orçamento, relatórios).
// Cada aba fica no seu arquivo finance-view-*.js; aqui só a montagem da tela e as reexportações.
export {
  catMeta,
  outMeta,
  ACC_ICON,
  isPaid,
  isCredit,
  accById,
  accountDisplayName,
  accountOptionLabel,
  accName,
  shiftMonth,
  ymLabel,
  accBalance,
  byCategory,
  cardInfo,
  nextCardDueDate,
  scheduledInvoicePrincipal,
} from './finance-view-base.js';
export { catChip, finRow, FIN_TABS, FIN_ACCOUNT_TABS, FIN_PLAN_TABS, FIN_REPORT_TABS } from './finance-view-parts.js';
export { UPCOMING_WINDOW_DAYS, calendarAgenda, upcomingDueItems } from './finance-view-summary.js';
export { filteredTx, txListHtml } from './finance-view-transactions.js';

export function viewFinancas() {
  return renderFinanceView({
    S,
    ui,
    gate,
    areaPageTitle,
    financePrivacyNotice,
    finSectionPicker,
    panels: {
      resumo: finResumo,
      lancamentos: finLanc,
      contas: finContasCartoes,
      planejamento: finPlanejamento,
      relatorios: finRel,
    },
  });
}
