import { h } from '../utils/dom.js';
import { gate } from './shell.js';
import { financePanelViews, financePrivacyNotice, renderFinanceView, S, ui } from './state.js';
import { finSectionPicker, finInstallments } from './finance-view-parts.js';
import { finResumo } from './finance-view-summary.js';
import { finGastosPanel, finLanc } from './finance-view-transactions.js';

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

// Filtro Tudo / PF / PJ: Resumo, Extrato e Contas desenham com uma cópia filtrada das finanças.
// Só existe para quem tem conta marcada como da empresa. Os dados salvos não mudam.
const hasBusiness = () => S.finance.accounts.some((account) => account.pj === true);

function scoped(render) {
  return () => {
    const scope = ui.finScope;
    if (!hasBusiness() || (scope !== 'pf' && scope !== 'pj')) return withScopeBar(render());
    const full = S.finance;
    const accounts = full.accounts.filter((account) => (account.pj === true) === (scope === 'pj'));
    const ids = new Set(accounts.map((account) => account.id));
    S.finance = {
      ...full,
      accounts,
      // Orçamento é pessoal: não entra na visão da empresa.
      budgets: scope === 'pj' ? {} : full.budgets,
      tx: full.tx.filter((tx) => ids.has(tx.accountId) || ids.has(tx.toAccountId)),
      recurring: (full.recurring || []).filter((item) => ids.has(item.accountId)),
    };
    try {
      const content = render();
      S.finance = full;
      return withScopeBar(content);
    } finally {
      S.finance = full;
    }
  };
}

function withScopeBar(content) {
  if (!hasBusiness()) return content;
  const current = ui.finScope === 'pf' || ui.finScope === 'pj' ? ui.finScope : 'all';
  return h`<div class="seg fin-scope" role="group" aria-label="Pessoa física ou empresa">${[
    ['all', 'Tudo'],
    ['pf', 'PF'],
    ['pj', 'PJ'],
  ].map(
    ([id, label]) =>
      h`<button type="button" data-action="fin-scope" data-v="${id}" aria-pressed="${String(id === current)}">${label}</button>`,
  )}</div>${content}`;
}

export function viewFinancas() {
  return renderFinanceView({
    S,
    ui,
    gate,
    financePrivacyNotice,
    finSectionPicker,
    panels: {
      resumo: () => (ui.finTab === 'metas' || ui.finResumoTab === 'metas' ? finResumo() : scoped(finResumo)()),
      contas: () => {
        const panel = () => {
          const hasDas = S.finance.accounts.some((account) => Array.isArray(account.mei));
          const sub = ['geral', hasDas && 'das', 'parcelas'].includes(ui.finContasTab) ? ui.finContasTab : 'geral';
          const seg = h`<div class="seg fin-subseg" role="group" aria-label="Dentro de Contas">${[
            ['geral', 'Saldos'],
            ['parcelas', 'Parcelas'],
            ...(hasDas ? [['das', 'MEI']] : []),
          ].map(
            ([id, label]) =>
              h`<button type="button" class="${id === sub ? 'is-active' : ''}" data-action="fin-contas-tab" data-v="${id}" aria-pressed="${String(id === sub)}">${label}</button>`,
          )}</div>`;
          const content =
            sub === 'das'
              ? financePanelViews?.das
                ? financePanelViews.das()
                : ''
              : sub === 'parcelas'
                ? finInstallments()
                : h`<section class="finance-accounts-section" aria-label="Contas e cartões">${financePanelViews?.contas()}</section>`;
          return { seg, content };
        };
        // As abas de Contas ficam sempre no mesmo lugar; o filtro PF/PJ vem logo abaixo e só some no MEI.
        // O DAS e o cartão do MEI sempre olham a conta da empresa, sem filtro.
        const unscoped = ui.finContasTab === 'das' && S.finance.accounts.some((a) => a.mei);
        let seg = '';
        const body = unscoped
          ? () => {
              const parts = panel();
              seg = parts.seg;
              return parts.content;
            }
          : scoped(() => {
              const parts = panel();
              seg = parts.seg;
              return parts.content;
            });
        const rendered = body();
        return h`${seg}${rendered}`;
      },
      // Gastos: total do mês, filtro por categoria e lista (sub-aba Categorias em barras).
      gastos: finGastosPanel,
      // Metas (legado): o planejamento com objetivos; a entrada normal é Resumo › Metas.
      metas: financePanelViews?.planejamento,
      extrato: scoped(finLanc),
    },
  });
}
