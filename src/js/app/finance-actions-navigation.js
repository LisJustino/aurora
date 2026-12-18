import { $ } from '../utils/dom.js';
import { today } from '../utils/dates.js';
import { ACTIONS } from './actions.js';
import {
  filteredTx,
  accName,
  isPaid,
  FIN_ACCOUNT_TABS,
  FIN_PLAN_TABS,
  FIN_VIEWS,
  FIN_REPORT_TABS,
  isCredit,
  shiftMonth,
} from './finance-view.js';
import { render } from './render.js';
import { toast, downloadFile } from './samples-backup.js';
import { ui, S } from './state.js';

// exportar CSV
const csvCell = (v) => {
  const s = String(v == null ? '' : v);
  return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
// Planilha do mês aberto (com os filtros da tela) ou do ano inteiro desse mês.
async function finCsv(period = 'month') {
  const year = ui.finMonth.slice(0, 4);
  const rows =
      period === 'year'
        ? S.finance.tx.filter((t) => t.date.startsWith(year)).sort((a, b) => a.date.localeCompare(b.date))
        : filteredTx(),
    head = [
      'Data',
      'Data de pagamento/recebimento',
      'Data da antecipação',
      'Tipo',
      'Descrição',
      'Categoria',
      'Conta',
      'Valor',
      'Juros já incluídos no valor',
      'Situação',
    ];
  const lines = rows.map((t) =>
    [
      t.date,
      t.settledDate || '',
      t.anticipatedDate || '',
      { in: 'Receita', out: 'Despesa', tr: 'Transferência' }[t.type],
      t.desc || '',
      t.category || '',
      accName(t.accountId),
      (t.type === 'out' ? -t.cents : t.cents) / 100,
      t.interestCents == null ? '' : t.interestCents / 100,
      isPaid(t) ? 'Pago' : 'Pendente',
    ]
      .map(csvCell)
      .join(';'),
  );
  const csv = '\uFEFF' + [head.join(';'), ...lines].join('\r\n'),
    name = `aurora-lancamentos-${period === 'year' ? year : ui.finMonth}.csv`;
  if (!rows.length)
    return toast(
      period === 'year' ? `Não há lançamentos em ${year}.` : 'Não há lançamentos para exportar neste filtro.',
      'info',
    );
  downloadFile(name, csv, 'text/csv;charset=utf-8');
  toast(period === 'year' ? `Planilha de ${year} baixada.` : 'Planilha do mês baixada.', 'success');
}

export function registerFinanceNavigationActions() {
  // Ações e formulários de Finanças
  Object.assign(ACTIONS, {
    'finance-category-rule-focus': () => document.querySelector('.finance-category-rule-form [name="phrase"]')?.focus(),
    'fin-tab': (el) => {
      if (!FIN_VIEWS.has(el.dataset.t)) {
        console.error('Aurora: seção de Finanças inválida.', el.dataset.t);
        return;
      }
      ui.finTab = el.dataset.t;
      if (ui.finTab === 'resumo') ui.finResumoTab = 'geral';
      if (ui.finTab === 'metas') {
        ui.finTab = 'resumo';
        ui.finResumoTab = 'metas';
        ui.finPlanTab = 'objetivos';
      } else if (ui.finTab === 'gastos') ui.finPlanTab = 'limites';
      render();
      // Trocar de aba rola até o topo da aba.
      window.scrollTo(0, 0);
      requestAnimationFrame(() => {
        const selected = $(`.fin-section-option[data-t="${ui.finTab}"]`);
        selected?.focus({ preventScroll: true });
        selected?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      });
    },
    'fin-account-tab': (el) => {
      if (!FIN_ACCOUNT_TABS.some(([key]) => key === el.dataset.t)) {
        console.error('Aurora: subseção de contas inválida.', el.dataset.t);
        return;
      }
      ui.finAccountTab = el.dataset.t;
      render();
      requestAnimationFrame(() => {
        const selected = $(`.finance-account-option[data-t="${ui.finAccountTab}"]`);
        selected?.focus({ preventScroll: true });
      });
    },
    'fin-plan-tab': (el) => {
      if (!FIN_PLAN_TABS.some(([key]) => key === el.dataset.t)) return;
      ui.finPlanTab = el.dataset.t;
      render();
      requestAnimationFrame(() => {
        $(`.finance-plan-option[data-t="${ui.finPlanTab}"]`)?.focus({ preventScroll: true });
      });
    },
    'fin-report-tab': (el) => {
      if (!FIN_REPORT_TABS.some(([key]) => key === el.dataset.t)) return;
      ui.finReportTab = el.dataset.t;
      render();
      requestAnimationFrame(() => {
        $(`.finance-report-option[data-t="${ui.finReportTab}"]`)?.focus({ preventScroll: true });
      });
    },
    'fin-view-mode': (el) => {
      const mode = el.dataset.mode === 'calendario' ? 'calendario' : 'lista';
      if (ui.finViewMode === mode) return;
      ui.finViewMode = mode;
      if (mode === 'calendario' && (!ui.finCalDay || !ui.finCalDay.startsWith(`${ui.finMonth}-`))) {
        ui.finCalDay = today().startsWith(`${ui.finMonth}-`) ? today() : `${ui.finMonth}-01`;
      }
      render();
    },
    'fin-cal-day': (el) => {
      const day = el.dataset.day;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '')) return;
      ui.finCalDay = day;
      render();
    },
    'fin-tag': (el) => {
      const tag = el.dataset.tag || '';
      ui.finTag = ui.finTag === tag ? '' : tag;
      render();
    },
    'fin-flow-range': (el) => {
      ui.finFlowRange = el.dataset.v === 'year' ? 'year' : '6m';
      render();
    },
    'fin-forecast-days': (el) => {
      const days = Number(el.dataset.v);
      if (![30, 60, 90].includes(days)) return;
      ui.finForecastDays = days;
      ui.finForecastExpanded = false;
      render();
    },
    'fin-forecast-more': () => {
      ui.finForecastExpanded = !ui.finForecastExpanded;
      render();
    },
    'acct-statement': (el) => {
      const id = el.dataset.id;
      if (!S.finance.accounts.some((account) => account.id === id)) return;
      ui.finTab = 'extrato';
      ui.finViewMode = 'lista';
      ui.finFilter = 'todos';
      ui.finAcc = id;
      ui.finCat = '';
      ui.finQ = '';
      ui.finTag = '';
      ui.finFiltersOpen = true;
      render();
      window.scrollTo(0, 0);
    },
    'invoice-shift': (el) => {
      const id = el.dataset.id,
        step = Number(el.dataset.d) === 1 ? 1 : -1;
      if (!S.finance.accounts.some((account) => account.id === id && isCredit(account))) return;
      const current = ui.finInvoiceShift[id] || 0;
      ui.finInvoiceShift = { ...ui.finInvoiceShift, [id]: Math.max(-24, Math.min(12, current + step)) };
      ui.openDetails[`invoice-${id}`] = true;
      render();
      requestAnimationFrame(() =>
        $(`[data-action="invoice-shift"][data-id="${id}"][data-d="${step}"]`)?.focus({ preventScroll: true }),
      );
    },
    'fin-resumo-tab': (el) => {
      const v = el.dataset.v;
      if (!['geral', 'proximos', 'metas'].includes(v)) return;
      ui.finResumoTab = v;
      if (v === 'metas') ui.finPlanTab = 'objetivos';
      render();
    },
    'fin-gastos-tab': (el) => {
      const v = el.dataset.v;
      if (!['lista', 'categorias'].includes(v)) return;
      ui.finGastosTab = v;
      render();
    },
    'fin-contas-tab': (el) => {
      const v = el.dataset.v;
      if (!['geral', 'das', 'parcelas'].includes(v)) return;
      ui.finContasTab = v;
      render();
    },
    'fin-next-month-all': () => {
      ui.finNextMonthAll = !ui.finNextMonthAll;
      render();
    },
    'fin-scope': (el) => {
      ui.finScope = el.dataset.v;
      ui.finAcc = '';
      try {
        localStorage.setItem('aurora-fin-scope', ui.finScope);
      } catch {
        /* sem armazenamento, vale só nesta visita */
      }
      render();
    },
    'fin-go': (el) => {
      const target = el.dataset.t;
      const accounts = target === 'contas' || target === 'cartoes';
      // Alvos antigos passam a apontar para as abas novas; data-sub de plano/relatório não existe
      // mais — quem aponta para Metas ou Gastos já usa o alvo novo direto.
      const legacyTargets = {
        cartoes: 'contas',
        lancamentos: 'extrato',
        planejamento: 'gastos',
        relatorios: 'gastos',
        orcamento: 'gastos',
      };
      ui.finTab = FIN_VIEWS.has(target) ? target : legacyTargets[target] || 'resumo';
      if (ui.finTab === 'metas') {
        ui.finTab = 'resumo';
        ui.finResumoTab = 'metas';
        ui.finPlanTab = 'objetivos';
      } else if (ui.finTab === 'gastos') ui.finPlanTab = 'limites';
      if (target === 'cartoes' || el.dataset.sub === 'cartoes') ui.finAccountTab = 'cartoes';
      if (el.dataset.sub === 'contas') ui.finAccountTab = 'contas';
      if (el.hasAttribute('data-clear-fin-filters')) {
        ui.finQ = '';
        ui.finAcc = '';
        ui.finCat = '';
        ui.finTag = '';
      }
      if (el.dataset.f) ui.finFilter = el.dataset.f;
      render();
      window.scrollTo(0, 0);
      requestAnimationFrame(() => {
        if (accounts) {
          const card = el.dataset.id && $(`.cc[data-card-id="${CSS.escape(el.dataset.id)}"]`);
          return card?.scrollIntoView({ block: 'start' });
        }
        const selected = $(`.fin-section-option[data-t="${ui.finTab}"]`);
        selected?.focus({ preventScroll: true });
        selected?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      });
    },
    'fin-filter': (el) => {
      ui.finFilter = el.dataset.f;
      render();
    },
    'fin-filters-toggle': () => {
      ui.finFiltersOpen = !ui.finFiltersOpen;
      render();
    },
    'fin-filters-clear': () => {
      ui.finFilter = 'todos';
      ui.finQ = '';
      ui.finAcc = '';
      ui.finCat = '';
      ui.finTag = '';
      const search = $('#fq');
      if (search) search.value = '';
      render();
    },
    'fin-month': (el) => {
      const n = Number(el.dataset.n);
      ui.finMonth = n === 0 ? '' : shiftMonth(ui.finMonth, n);
      if (ui.finViewMode === 'calendario') {
        ui.finCalDay = today().startsWith(`${ui.finMonth}-`) ? today() : `${ui.finMonth}-01`;
      }
      render();
    },
    'rep-kind': (el) => {
      ui.repKind = el.dataset.k;
      render();
    },
    'rep-basis': (el) => {
      ui.repBasis = el.dataset.b === 'cash' ? 'cash' : 'competence';
      render();
    },
    'fin-csv': (el) => finCsv(el.dataset.period === 'year' ? 'year' : 'month'),
  });
}
