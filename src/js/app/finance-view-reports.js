import { esc, h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { dayDiff, MESES, pk, shortDate, today } from '../utils/dates.js';
import { monthlyCloseSummary as summarizeMonthlyClose, reportMonthStats } from '../features/finance/calculations.js';
import { buildCashflowForecast, FORECAST_HORIZONS } from '../features/finance/cashflow-forecast.js';
import { extractFinanceTags } from '../features/finance/quick-entry.js';
import { budgetReport } from '../features/finance/budget-insights.js';
import { plural } from './core.js';
import { finCompare } from './finance-extras.js';
import { areaEmpty, brl, cap, empty, expenseTitle, money } from './shell.js';
import { S, ui } from './state.js';
import {
  catMeta,
  outMeta,
  accById,
  accountDisplayName,
  accountOptionLabel,
  shiftMonth,
  ymLabel,
  monthStats,
  byCategory,
} from './finance-view-base.js';
import { donut, finRow, monthNav, FIN_REPORT_TABS, finReportPicker } from './finance-view-parts.js';
import { finRitmo, monthlyFlowChart } from './finance-view-summary.js';
import { finMonthRange, finStartDay, thisFinMonth } from './finance-period.js';
import { finYearReport } from './finance-tools.js';

// Finanças: aba Relatórios
function finMonthClose(ym) {
  const close = summarizeMonthlyClose(S.finance.tx, ym, accById, finStartDay());
  return h`<details class="card finance-month-close" id="d-month-close" ${ui.openDetails['month-close'] ? raw('open') : ''}>
    <summary class="finance-month-close-summary"><span><b>Fechamento do mês</b><small>${cap(ymLabel(ym))} · revisão por competência</small></span><span
      class="finance-close-summary-hint">Detalhes${icon('chevDown', 14)}</span></summary>
    <p class="small muted">Compras no cartão entram no mês da compra; o pagamento da fatura é uma transferência.</p>
    <dl class="finance-close-stats">
      <div><dt>Resultado do mês</dt><dd
        class="${close.resultCents < 0 ? 'is-negative' : ''}">${money(close.resultCents)}</dd></div>
      <div><dt>Já recebido</dt><dd>${money(close.inPaid)}</dd></div>
      <div><dt>Já pago em contas</dt><dd>${money(close.outPaid)}</dd></div>
      <div><dt>Pendente em contas</dt><dd>${money(close.pendingInCents + close.pendingOutCents)}</dd><small>${money(close.pendingInCents)} a receber · ${money(close.pendingOutCents)} a pagar</small></div>
      <div><dt>Lançamentos fixos</dt><dd>${money(close.recurringCents)}</dd><small>${close.recurringCount} ${plural(close.recurringCount, 'lançamento', 'lançamentos')}</small></div>
      <div><dt>Compras no cartão</dt><dd>${money(close.cardOut)}</dd><small>Não reduz o saldo das contas.</small></div>
    </dl>
    <div class="finance-close-next">${
      close.topExpense
        ? h`<p><b>Maior categoria de despesa:</b> ${expenseTitle(close.topExpense[0])} · ${money(close.topExpense[1])}.</p>`
        : empty(
            'Nenhuma despesa neste mês',
            'Quando você lançar despesas, o fechamento mostra a maior categoria aqui.',
            '',
            'wallet',
          )
    }
      <div class="row"><button type="button" class="btn ghost sm" data-action="fin-go" data-t="lancamentos"
        data-f="pendentes" data-clear-fin-filters>Conferir pendências</button><button type="button" class="btn ghost sm"
        data-action="fin-go" data-t="relatorios" data-sub="comparar">Comparar meses</button></div>
    </div>
  </details>`;
}
function finRelatorioMensal(ym) {
  const F = S.finance,
    cur = ym === thisFinMonth();
  const items = budgetReport({
    transactions: F.tx,
    budgets: F.budgets,
    settings: S.settings.prefs.financeBudgetSettings,
    month: ym,
    previousMonth: shiftMonth(ym, -1),
    throughDay: cur ? dayDiff(today(), finMonthRange(ym).from) + 1 : null,
    accountForId: accById,
    formatMoney: brl,
    shiftMonth,
    startDay: finStartDay(),
  });
  if (!items.length) return '';
  return h`<section class="card finance-month-report" aria-labelledby="finance-month-report-title"><div
    class="head"><div><p class="section-kicker">${cur ? 'Até hoje' : ymLabel(ym)}</p><h2
    id="finance-month-report-title">Relatório do mês</h2></div></div>
    <ul class="finance-report-list">${items.map(
      (item) => h`<li
      class="finance-report-item is-${item.tone}">${item.text}</li>`,
    )}</ul></section>`;
}
function finTagBreakdown(txs, kind) {
  const totals = new Map();
  txs
    .filter((tx) => tx.type === kind)
    .forEach((tx) => {
      extractFinanceTags(tx.desc).forEach((tag) => {
        totals.set(tag, (totals.get(tag) || 0) + tx.cents);
      });
    });
  const rows = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  if (!rows.length) return '';
  const max = Math.max(1, rows[0][1]);
  return h`<section class="card finance-tag-report"><h2>Por etiqueta (#tags)</h2><ul class="category-bars">${rows.map(
    ([tag, cents]) =>
      h`<li><span class="category-bar-icon" style="--category-tone:var(--accent)">${icon('tag', 15)}</span><span
        class="category-bar-copy"><span>#${tag}</span><span class="category-bar-track"><i
        style="width:${Math.round((cents / max) * 100)}%;--category-tone:var(--accent)"></i></span></span><b>${money(cents)}</b><small></small></li>`,
  )}</ul></section>`;
}
function finTopExpenses(st) {
  const top = st.tx
    .filter((t) => t.type === 'out')
    .sort((a, b) => b.cents - a.cents)
    .slice(0, 5);
  if (!top.length) return '';
  return h`<section class="card finance-top-expenses"><h2>Maiores despesas do mês</h2><ul
    class="list">${top.map((t) => finRow(t, { showDate: true }))}</ul></section>`;
}
function finCategoryTrend(txs, ym) {
  const span = Array.from({ length: 6 }, (_, i) => shiftMonth(ym, i - 5));
  const perMonth = span.map((m) => ({
    m,
    totals: new Map(byCategory(reportMonthStats(txs, m, accById, ui.repBasis, finStartDay()).tx, 'out')),
  }));
  const overall = new Map();
  perMonth.forEach(({ totals }) =>
    totals.forEach((value, name) => overall.set(name, (overall.get(name) || 0) + value)),
  );
  const names = [...overall.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  if (!names.length) return '';
  const category = names.includes(ui.repCat) ? ui.repCat : names[0];
  const values = perMonth.map(({ m, totals }) => ({ m, cents: totals.get(category) || 0 }));
  const max = Math.max(1, ...values.map((item) => item.cents));
  const average = Math.round(values.reduce((sum, item) => sum + item.cents, 0) / values.length);
  const meta = outMeta(category);
  return h`<section class="card finance-category-trend"><div class="head"><h2>Categoria mês a mês</h2></div>
    <label class="finance-report-account"><span class="sr">Escolher categoria</span><select
      data-change="rep-cat">${names.map(
        (name) => h`<option class="expense-name"
      value="${name}" ${name === category ? raw('selected') : ''}>${expenseTitle(name)}</option>`,
      )}</select></label>
    <ul class="category-bars">${values.map(
      (item) => h`<li><span
      class="category-bar-copy"><span>${MESES[Number(item.m.slice(5)) - 1]}</span><span class="category-bar-track"><i
      style="width:${Math.round((item.cents / max) * 100)}%;--category-tone:${meta.c}"></i></span></span><b>${money(item.cents)}</b></li>`,
    )}</ul>
    <p class="small muted">Média de ${money(average)} por mês nos últimos 6 meses.</p></section>`;
}
function forecastChartSvg(forecast, hidden) {
  if (hidden) {
    return h`<div class="finance-forecast-chart is-hidden" role="img"
      aria-label="Gráfico de projeção oculto no modo discreto"><p class="small muted">Gráfico oculto enquanto os valores estiverem escondidos.</p></div>`;
  }
  const points = forecast.points;
  if (!points.length) return '';
  const width = 600;
  const height = 156;
  const padX = 12;
  const padY = 16;
  const values = points.map((point) => point.balanceCents);
  const minVal = Math.min(...values, 0);
  const maxVal = Math.max(...values, 0);
  const span = Math.max(100, maxVal - minVal);
  const xFor = (index) => padX + (index / Math.max(1, points.length - 1)) * (width - padX * 2);
  const yFor = (cents) => height - padY - ((cents - minVal) / span) * (height - padY * 2);
  const coords = points.map((point, index) => [xFor(index), yFor(point.balanceCents)]);
  const line = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const baseY = yFor(0);
  const area = `${coords[0][0].toFixed(1)},${baseY.toFixed(1)} ${line} ${coords[coords.length - 1][0].toFixed(1)},${baseY.toFixed(1)}`;
  const lowIndex = points.findIndex((point) => point.date === forecast.lowestPoint.date);
  const lowCoord = lowIndex >= 0 ? coords[lowIndex] : null;
  const dipsNegative = forecast.lowestPoint.balanceCents < 0;
  const midPoint = points[Math.floor(points.length / 2)];
  const summary = `Projeção de ${forecast.horizonDays} dias: saldo inicial ${brl(forecast.startBalanceCents)}, saldo final previsto ${brl(forecast.endBalanceCents)}, menor saldo ${brl(forecast.lowestPoint.balanceCents)} em ${shortDate(forecast.lowestPoint.date)}.`;
  return h`<div class="finance-forecast-chart">
    <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="${summary}">
      ${
        minVal < 0 && maxVal > 0
          ? raw(
              `<line class="forecast-zero-line" x1="${padX}" y1="${baseY.toFixed(1)}" x2="${width - padX}" y2="${baseY.toFixed(1)}" />`,
            )
          : ''
      }
      ${raw(`<polygon class="forecast-area${dipsNegative ? ' is-warn' : ''}" points="${area}" />`)}
      ${raw(`<polyline class="forecast-line${dipsNegative ? ' is-warn' : ''}" points="${line}" />`)}
      ${
        lowCoord
          ? raw(
              `<circle class="forecast-low-dot${dipsNegative ? ' is-warn' : ''}" cx="${lowCoord[0].toFixed(1)}" cy="${lowCoord[1].toFixed(1)}" r="4.5"><title>Menor saldo: ${esc(brl(forecast.lowestPoint.balanceCents))} em ${esc(shortDate(forecast.lowestPoint.date))}</title></circle>`,
            )
          : ''
      }
    </svg>
    <div class="finance-forecast-axis" aria-hidden="true">
      <span>Hoje (${shortDate(forecast.asOfDate)})</span>
      <span>${midPoint ? shortDate(midPoint.date) : ''}</span>
      <span>${shortDate(forecast.endDate)}</span>
    </div>
  </div>`;
}
export function finCashflowForecast() {
  const F = S.finance;
  const now = today();
  const horizonDays = FORECAST_HORIZONS.includes(ui.finForecastDays) ? ui.finForecastDays : 30;
  const forecast = buildCashflowForecast({
    accounts: F.accounts,
    transactions: F.tx,
    recurring: F.recurring || [],
    asOfDate: now,
    horizonDays,
    shiftMonth,
    parseDate: pk,
    accountDisplayName,
  });
  const hidden = Boolean(ui.financeValuesHidden);
  const LIMIT = 12;
  const shownDays = ui.finForecastExpanded ? forecast.eventDays : forecast.eventDays.slice(0, LIMIT);
  return h`<section class="card finance-forecast" aria-labelledby="finance-forecast-title">
    <div class="head">
      <div>
        <p class="section-kicker">Fluxo futuro</p>
        <h2 id="finance-forecast-title">Projeção de saldo (${horizonDays} dias)</h2>
        <p class="small muted">De hoje (${shortDate(forecast.asOfDate)}) até ${shortDate(forecast.endDate)}.</p>
      </div>
      <div class="seg sm" role="group" aria-label="Horizonte da projeção">${FORECAST_HORIZONS.map(
        (days) => h`<button type="button" aria-pressed="${String(horizonDays === days)}"
          data-action="fin-forecast-days" data-v="${days}">${days} dias</button>`,
      )}</div>
    </div>
    ${
      forecast.firstNegativeDate
        ? h`<aside class="notice finance-forecast-alert is-warn" role="status">${icon('alert', 17)}<span>O saldo previsto fica negativo a partir de <b>${shortDate(forecast.firstNegativeDate)}</b>${hidden ? '.' : h` (menor ponto: <b>${money(forecast.lowestPoint.balanceCents)}</b> em ${shortDate(forecast.lowestPoint.date)}).`}</span></aside>`
        : forecast.eventDays.length
          ? h`<aside class="notice finance-forecast-alert is-ok" role="status">${icon('check', 17)}<span>Com os compromissos cadastrados, seu saldo se mantém positivo nos próximos ${horizonDays} dias.</span></aside>`
          : ''
    }
    <div class="finance-forecast-kpis">
      <div class="finance-forecast-kpi"><span>Saldo hoje</span><b class="${forecast.startBalanceCents < 0 ? 'fin-expense' : ''}">${money(forecast.startBalanceCents)}</b></div>
      <div class="finance-forecast-kpi"><span>Em ${horizonDays} dias</span><b class="${forecast.endBalanceCents < 0 ? 'fin-expense' : 'fin-income'}">${money(forecast.endBalanceCents)}</b></div>
      <div class="finance-forecast-kpi"><span>Entradas previstas</span><b class="fin-income">+${money(forecast.totalInCents)}</b></div>
      <div class="finance-forecast-kpi"><span>Saídas previstas</span><b class="fin-expense">−${money(forecast.totalOutCents)}</b></div>
    </div>
    ${forecastChartSvg(forecast, hidden)}
    <p class="small muted finance-forecast-low">Menor saldo previsto no período: <b class="${forecast.lowestPoint.balanceCents < 0 ? 'fin-expense' : ''}">${money(forecast.lowestPoint.balanceCents)}</b> em ${forecast.lowestPoint.date === now ? 'hoje' : shortDate(forecast.lowestPoint.date)}.</p>
  </section>
  <section class="card finance-forecast-timeline" aria-labelledby="finance-forecast-timeline-title">
    <div class="head">
      <div>
        <h3 id="finance-forecast-timeline-title">Linha do tempo prevista</h3>
        <p class="small muted">${
          forecast.eventDays.length
            ? `${forecast.eventDays.length} ${plural(forecast.eventDays.length, 'dia com movimentação prevista', 'dias com movimentações previstas')}.`
            : `Nenhuma conta pendente, fatura ou lançamento fixo previsto nos próximos ${horizonDays} dias.`
        }</p>
      </div>
    </div>
    ${
      shownDays.length
        ? h`<ol class="finance-forecast-days">${shownDays.map(
            (entry) => h`<li class="finance-forecast-day${entry.balanceCents < 0 ? ' is-negative' : ''}">
              <div class="finance-forecast-day-head">
                <b>${entry.date === now ? `Hoje · ${shortDate(entry.date)}` : shortDate(entry.date)}</b>
                <span class="finance-forecast-day-balance">Saldo: <b class="${entry.balanceCents < 0 ? 'fin-expense' : ''}">${money(entry.balanceCents)}</b></span>
              </div>
              <ul class="finance-forecast-day-items">${entry.items.map(
                (item) => h`<li>
                  <span class="grow">
                    <span class="ttl ${item.deltaCents < 0 ? 'expense-name' : ''}">${item.label}</span>
                    <small class="small muted">${item.overdue ? h`<span class="m-warn">Atrasado (${shortDate(item.originalDate)})</span>${item.detail ? ` · ${item.detail}` : ''}` : item.detail}</small>
                  </span>
                  <b class="amt ${item.deltaCents >= 0 ? 'in' : 'out'}">${item.deltaCents >= 0 ? '+' : '−'}${money(Math.abs(item.deltaCents))}</b>
                </li>`,
              )}</ul>
            </li>`,
          )}</ol>${
            forecast.eventDays.length > LIMIT
              ? h`<button type="button" class="btn sm ghost" data-action="fin-forecast-more">${ui.finForecastExpanded ? 'Mostrar menos dias' : `Ver todos os ${forecast.eventDays.length} dias`}</button>`
              : ''
          }`
        : areaEmpty(
            'Sem movimentações futuras no período.',
            'Cadastre lançamentos fixos, parcelas ou contas pendentes para acompanhar sua projeção de caixa aqui.',
            h`<button type="button" class="btn primary" data-action="fin-go" data-t="planejamento"
              data-sub="compromissos">Gerenciar fixos e parcelas</button>`,
            'trendUp',
            'h4',
          )
    }
    <p class="fine muted">Considera contas pendentes, parcelas, faturas de cartão e lançamentos fixos ativos. Novas compras à vista ou no cartão entram assim que forem registradas.</p>
  </section>`;
}
export function finRel() {
  const ym = ui.finMonth,
    kind = ui.repKind;
  const active = FIN_REPORT_TABS.some(([id]) => id === ui.finReportTab) ? ui.finReportTab : 'resumo';
  const reportTx =
    ui.repAcc && accById(ui.repAcc)
      ? S.finance.tx.filter((t) => t.accountId === ui.repAcc || t.toAccountId === ui.repAcc)
      : S.finance.tx;
  const st = reportMonthStats(reportTx, ym, accById, ui.repBasis, finStartDay());
  const list = byCategory(st.tx, kind),
    total = list.reduce((s, [, v]) => s + v, 0);
  const col = (n) => (kind === 'out' ? outMeta(n).c : catMeta({ type: 'in', category: n }).c);
  const months = Array.from({ length: 6 }, (_, i) => {
    const m = shiftMonth(ym, i - 5),
      s = reportMonthStats(reportTx, m, accById, ui.repBasis, finStartDay());
    return { l: MESES[Number(m.slice(5)) - 1], i: s.inAll, o: s.outAll };
  });
  const avgOut = Math.round(months.reduce((s, m) => s + m.o, 0) / 6);
  const monthTransactions = monthStats(ym);
  let content;
  if (active === 'projecao') {
    content = finCashflowForecast();
  } else if (active === 'categorias') {
    content = h`<section class="card finance-report-categories">
      <div class="finance-report-controls">
        <div class="seg" role="group" aria-label="Período do relatório"><button type="button"
          aria-pressed="${ui.repBasis === 'competence'}" data-action="rep-basis"
          data-b="competence">Competência</button><button type="button" aria-pressed="${ui.repBasis === 'cash'}"
          data-action="rep-basis" data-b="cash">Caixa</button></div>
        <div class="seg" role="group" aria-label="Tipo"><button type="button" aria-pressed="${kind === 'out'}"
          data-action="rep-kind" data-k="out">Despesas</button><button type="button" aria-pressed="${kind === 'in'}"
          data-action="rep-kind" data-k="in">Receitas</button></div>
        <label class="finance-report-account"><span class="sr">Filtrar relatório por conta</span><select
          data-change="rep-acc"><option value="">Todas as contas</option>${S.finance.accounts.map(
            (a) => h`<option
          class="user-value"
          value="${a.id}" ${ui.repAcc === a.id ? raw('selected') : ''}>${accountOptionLabel(a)}</option>`,
          )}</select></label>
      </div>
      <p class="fine">${
        ui.repBasis === 'cash'
          ? 'Por data de pagamento ou recebimento. Pagamentos de fatura entram como saída no dia em que foram registrados; lançamentos antigos sem data de liquidação usam a data do lançamento.'
          : 'Por data em que a receita ou despesa aconteceu. Compras no cartão aparecem neste mês, independentemente do pagamento da fatura.'
      }</p>
      ${
        list.length
          ? h`<div class="finance-report-donut-layout"><div class="donut-row"><div class="donut-w">${donut(
              list.map(([n, v]) => ({ v, c: col(n) })),
              total,
              (kind === 'out' ? 'Despesas' : 'Receitas') + ' do mês por categoria',
            )}<div class="dc"><b>${money(total)}</b><span>${kind === 'out' ? 'gastos' : 'recebidos'}</span></div></div></div>
        <ul class="list">${list.map(
          ([n, v]) => h`<li><span class="sw" style="background:${col(n)}"></span><span
          class="grow ttl ${kind === 'out' ? 'expense-name' : ''}">${kind === 'out' ? expenseTitle(n) : n}</span><span
          class="small muted">${Math.round((v / total) * 100)}%</span><b>${money(v)}</b></li>`,
        )}</ul></div>`
          : areaEmpty(
              kind === 'out' ? 'Nenhuma despesa neste mês.' : 'Nenhuma receita neste mês.',
              'Quando houver lançamentos, este relatório mostrará a divisão por categoria.',
              h`<button type="button" class="btn primary"
                data-action="${kind === 'out' ? 'tx-new' : 'tx-new-in'}">${icon('plus', 16)}${kind === 'out' ? 'Criar despesa' : 'Criar receita'}</button>`,
              kind === 'out' ? 'pie' : 'wallet',
              'h3',
            )
      }</section>
      ${finTagBreakdown(st.tx, kind)}
      ${finTopExpenses(st)}
      ${finCategoryTrend(reportTx, ym)}`;
  } else if (active === 'comparar') {
    content = finCompare();
  } else if (active === 'ano') {
    content = finYearReport();
  } else {
    content = h`${finRelatorioMensal(ym)}
      ${finRitmo(ym, monthTransactions, ym === thisFinMonth())}
      ${finMonthClose(ym)}
      ${monthlyFlowChart(ym, avgOut)}`;
  }
  return h`${!['comparar', 'projecao', 'ano'].includes(active) ? monthNav() : ''}${finReportPicker()}<div id="fin-report-panel" role="tabpanel"
    aria-label="Relatório selecionado">${content}</div>`;
}
