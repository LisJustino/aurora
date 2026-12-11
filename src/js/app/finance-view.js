import { h } from '../utils/dom.js';
import { areaPageTitle, gate } from './shell.js';
import { financePanelViews, financePrivacyNotice, renderFinanceView, S, ui } from './state.js';
import { finSectionPicker } from './finance-view-parts.js';
import { finMonthHead, finResumo } from './finance-view-summary.js';
import { finLanc } from './finance-view-transactions.js';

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
  cardStatements,
  nextCardDueDate,
  scheduledInvoicePrincipal,
} from './finance-view-base.js';
export {
  catChip,
  finRow,
  FIN_TABS,
  FIN_VIEWS,
  FIN_ACCOUNT_TABS,
  FIN_PLAN_TABS,
  FIN_REPORT_TABS,
} from './finance-view-parts.js';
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
    finMonthHead,
    panels: {
      resumo: finResumo,
      contas: () =>
        h`<section class="finance-accounts-section" aria-label="Contas e cartões">${financePanelViews?.contas()}</section>`,
      lancamentos: finLanc,
      planejamento: financePanelViews?.planejamento,
    },
  });
}
