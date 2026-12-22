import { $ } from '../utils/dom.js';
import { today } from '../utils/dates.js';
import { ACTIONS } from './actions.js';
import { filteredTx, accName, isPaid, FIN_REPORT_TABS, isCredit, shiftMonth } from './finance-view.js';
import { nav, render } from './render.js';
import { financePage, financePagePath } from '../features/finance/pages.js';
import { saveFile, toast } from './samples-backup.js';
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
  if (!(await saveFile(name, csv, 'text/csv;charset=utf-8'))) return;
  toast(period === 'year' ? `Planilha de ${year} baixada.` : 'Planilha do mês baixada.', 'success');
}

// Abre uma página de Finanças pelo endereço; se já estiver nela, só redesenha com os filtros novos.
function openFinancePage(value) {
  const page = financePage(value);
  if (ui.route === 'financas' && financePage(ui.finTab) === page) {
    render();
    window.scrollTo(0, 0);
    return;
  }
  nav(financePagePath(page));
}

export function registerFinanceNavigationActions() {
  Object.assign(ACTIONS, {
    'finance-category-rule-focus': () => document.querySelector('.finance-category-rule-form [name="phrase"]')?.focus(),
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
      ui.finViewMode = 'lista';
      ui.finFilter = 'todos';
      ui.finAcc = id;
      ui.finCat = '';
      ui.finQ = '';
      ui.finTag = '';
      ui.finFiltersOpen = true;
      openFinancePage('extrato');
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
      if (!['geral', 'proximos'].includes(v)) return;
      ui.finResumoTab = v;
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
      if (el.dataset.report) ui.finReportTab = el.dataset.report;
      if (el.hasAttribute('data-clear-fin-filters')) {
        ui.finQ = '';
        ui.finAcc = '';
        ui.finCat = '';
        ui.finTag = '';
      }
      if (el.dataset.f) ui.finFilter = el.dataset.f;
      openFinancePage(target);
      if (!el.dataset.id) return;
      requestAnimationFrame(() =>
        $(`.cc[data-card-id="${CSS.escape(el.dataset.id)}"]`)?.scrollIntoView({ block: 'start' }),
      );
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
