import { h } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { brl as formatBRL } from '../utils/currency.js';
import { addDays, dayDiff, longDate, MESES_L, pad, shortDate, today } from '../utils/dates.js';
import { savingsRatePercent } from '../features/finance/calculations.js';
import { brl, expenseTitle, money } from './shell.js';
import { S, ui } from './state.js';
import { catMeta, shiftMonth, monthStats, byCategory } from './finance-view-base.js';
import { finMonthRange, finStartDay, thisFinMonth } from './finance-period.js';

// Finanças: aba Resumo
export function expenseTrendChart(ym, cur) {
  if (ym > thisFinMonth()) {
    return h`<p class="fine finance-trend-empty">Este mês ainda é futuro; não há evolução diária real para mostrar.</p>`;
  }
  const range = finMonthRange(ym);
  const lastDay = cur ? today() : range.to;
  const monthRange = ui.financeTrendRange === 'month';
  const days = monthRange
    ? Array.from({ length: dayDiff(lastDay, range.from) + 1 }, (_, index) => addDays(range.from, index))
    : Array.from({ length: 7 }, (_, index) => addDays(lastDay, index - 6));
  const rangeLabel = monthRange ? 'Despesas do mês' : 'Despesas nos últimos 7 dias';
  const totals = days.map((day) =>
    S.finance.tx
      .filter((transaction) => transaction.type === 'out' && transaction.date === day)
      .reduce((sum, transaction) => sum + transaction.cents, 0),
  );
  const max = Math.max(1, ...totals);
  const selectedDay = days.includes(ui.financeWeekDay) ? ui.financeWeekDay : '';
  // Valor curto em cima de cada barra, sem "R$" (o gráfico já é de reais), para caber em 12 px numa coluna
  // de 40 px no celular. O valor completo fica no rótulo da barra e na linha do dia escolhido.
  const compactAmount = (cents) => {
    if (ui.financeValuesHidden) return '••••';
    const value = Math.round(cents / 100);
    const short = (amount, unit) =>
      `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: amount < 10 ? 1 : 0 }).format(amount)} ${unit}`;
    if (value >= 1_000_000_000) return short(value / 1_000_000_000, 'bi');
    if (value >= 1_000_000) return short(value / 1_000_000, 'mi');
    if (value >= 1_000) return short(value / 1_000, 'mil');
    return String(value);
  };
  const summary = days
    .map((day, index) => `${longDate(day)}: ${ui.financeValuesHidden ? 'valor oculto' : formatBRL(totals[index])}`)
    .join('; ');
  const selectedIndex = days.indexOf(selectedDay);
  const showDayLabel = (index) => !monthRange || index === 0 || (index + 1) % 5 === 0 || index === days.length - 1;
  return h`<div class="finance-week-chart" role="group" aria-label="${rangeLabel}">
    <div class="finance-week-chart-grid${monthRange ? ' is-month' : ''}" style="--week-cols:${days.length}">${days.map(
      (day, index) => {
        const selected = day === selectedDay;
        const percentage = totals[index] ? Math.max(4, Math.round((totals[index] / max) * 100)) : 0;
        return h`<div class="finance-week-chart-column">
        ${
          monthRange
            ? ''
            : h`<span class="finance-week-chart-value"
          aria-hidden="true">${compactAmount(totals[index])}</span>`
        }
        <button type="button"
          class="finance-week-chart-bar${day === today() ? ' is-today' : ''}${selected ? ' is-selected' : ''}${totals[index] ? ' has-value' : ''}"
          id="finance-week-day-${day}" data-action="finance-week-day" data-day="${day}"
          aria-pressed="${String(selected)}"
          aria-label="${longDate(day)}: ${ui.financeValuesHidden ? 'valor oculto' : formatBRL(totals[index])}">
          <span class="finance-week-chart-track" aria-hidden="true"><span
            style="--week-fill:${percentage}%"></span></span>
        </button>
        <span class="finance-week-chart-day"
          aria-hidden="true">${showDayLabel(index) ? (monthRange ? String(Number(day.slice(8))) : shortDate(day)) : ''}</span>
      </div>`;
      },
    )}</div>
    ${
      selectedDay
        ? h`<p class="finance-week-chart-selected"
      aria-live="polite"><b>${longDate(selectedDay)}:</b> ${money(totals[selectedIndex])}</p>`
        : ''
    }
    <span class="sr">${rangeLabel}: ${summary}</span>
  </div>`;
}

export function finRitmo(ym, st, cur) {
  if (!st.outAll && !st.inAll) return '';
  const range = finMonthRange(ym),
    dim = dayDiff(range.to, range.from) + 1,
    day = cur ? dayDiff(today(), range.from) + 1 : dim;
  const elapsed = cur ? today() : range.to;
  const seen = st.tx.filter((t) => t.date <= elapsed),
    out = seen.filter((t) => t.type === 'out').reduce((s, t) => s + t.cents, 0),
    income = seen.filter((t) => t.type === 'in').reduce((s, t) => s + t.cents, 0);
  const prevYM = shiftMonth(ym, -1),
    prev = monthStats(prevYM),
    prevRange = finMonthRange(prevYM),
    prevDim = dayDiff(prevRange.to, prevRange.from) + 1;
  const prevDay = cur ? Math.min(day, prevDim) : prevDim,
    prevEnd = addDays(prevRange.from, prevDay - 1);
  const prevOut = prev.tx.filter((t) => t.type === 'out' && t.date <= prevEnd).reduce((s, t) => s + t.cents, 0);
  const avg = Math.round(out / day),
    proj = cur ? Math.round((out / day) * dim) : null;
  const delta = prevOut ? Math.round(((out - prevOut) / prevOut) * 100) : null,
    rate = income > 0 ? Math.round(((income - out) / income) * 100) : null;
  const top = byCategory(seen, 'out')[0];
  return h`<section class="surface-open finance-rhythm"><div class="head"><div><h2>Evolução das despesas</h2><p
    class="small muted">${ui.financeTrendRange === 'month' ? 'Mês inteiro' : `Últimos 7 dias${cur ? '' : ' do período selecionado'}`}</p></div>
      <div class="scroll-x finance-trend-range" role="group" aria-label="Período do gráfico"><button type="button"
        class="chip" aria-pressed="${ui.financeTrendRange !== 'month'}" data-action="finance-trend-range"
        data-v="7d">7 dias</button><button type="button" class="chip" aria-pressed="${ui.financeTrendRange === 'month'}"
        data-action="finance-trend-range" data-v="month">Mês</button></div></div>
    ${expenseTrendChart(ym, cur)}
    <div class="stats3"><div><b>${money(avg)}</b><span>Gasto médio por dia ${finStartDay() === 1 ? `até ${day}` : `em ${day} dias`}</span></div>${proj !== null ? h`<div><b>${money(proj)}</b><span>Projeção com base nos dias decorridos</span></div>` : h`<div><b>${money(out)}</b><span>Despesas até o fim do mês</span></div>`}<div><b
      class="${delta !== null && delta > 0 ? 'err' : ''}">${delta === null ? '—' : (delta > 0 ? '+' : '') + delta + '%'}</b><span>vs. mesmo período anterior</span></div></div>
    <p class="small muted">${rate !== null ? (rate >= 0 ? `Você está guardando ${rate}% da receita deste mês.` : `As despesas superaram a receita em ${Math.abs(rate)}%.`) : 'Sem receitas registradas neste mês.'}${
      top
        ? h` Maior gasto: <span
      class="expense-name">${expenseTitle(top[0])}</span> (${money(top[1])}).`
        : ''
    }</p></section>`;
}
const CATEGORY_BAR_LIMIT = 5;
export function categoryBars(items, total) {
  const rest = items.slice(CATEGORY_BAR_LIMIT);
  const restValue = rest.reduce((sum, [, value]) => sum + value, 0);
  const rows = items.slice(0, CATEGORY_BAR_LIMIT).map(([name, value]) => {
    const meta = catMeta({ type: 'out', category: name });
    const percent = total ? Math.round((value / total) * 100) : 0;
    return h`<li><span class="category-bar-icon" style="--category-tone:${meta.c}">${icon(meta.i, 15)}</span><span
      class="category-bar-copy"><span class="expense-name">${expenseTitle(name)}</span><span
      class="category-bar-track"><i
      style="width:${percent}%;--category-tone:${meta.c}"></i></span></span><b>${money(value)}</b><small>${percent}%</small></li>`;
  });
  if (rest.length) {
    const percent = total ? Math.round((restValue / total) * 100) : 0;
    rows.push(
      h`<li class="category-bar-others"><span class="category-bar-icon"
        style="--category-tone:var(--muted)">${icon('pie', 15)}</span><span class="category-bar-copy"><span
        class="expense-name">Outras categorias (${rest.length})</span><span class="category-bar-track"><i
        style="width:${percent}%;--category-tone:var(--muted)"></i></span></span><b>${money(restValue)}</b><small>${percent}%</small></li>`,
    );
  }
  return h`<ul class="category-bars">${rows}</ul>`;
}
export function categoryDonut(items, total) {
  if (!total || !items.length) return '';
  const top = items.slice(0, CATEGORY_BAR_LIMIT);
  const restValue = items.slice(CATEGORY_BAR_LIMIT).reduce((sum, [, value]) => sum + value, 0);
  const slices = [
    ...top.map(([name, value]) => [value, catMeta({ type: 'out', category: name }).c]),
    ...(restValue ? [[restValue, 'var(--muted)']] : []),
  ];
  let acc = 0;
  const stops = slices.map(([value, tone]) => {
    const start = (acc / total) * 100;
    acc += value;
    return `${tone} ${start.toFixed(2)}% ${((acc / total) * 100).toFixed(2)}%`;
  });
  const leader = top[0];
  const leaderPercent = Math.round((leader[1] / total) * 100);
  return h`<div class="category-donut" role="img"
    aria-label="Maior categoria: ${expenseTitle(leader[0])}, ${leaderPercent}% das despesas do mês"><span
    class="category-donut-ring" style="background:conic-gradient(${stops.join(',')})"></span><span
    class="category-donut-center"><small>Despesas</small><b>${money(total)}</b></span></div>`;
}
const FLOW_CHART_MONTHS = 6;
export function monthlyFlowChart(ym, avgOut = null) {
  const yearMode = ui.finFlowRange === 'year';
  const year = ym.slice(0, 4);
  const months = yearMode
    ? Array.from({ length: 12 }, (_, index) => `${year}-${pad(index + 1)}`)
    : Array.from({ length: FLOW_CHART_MONTHS }, (_, index) => shiftMonth(ym, index - (FLOW_CHART_MONTHS - 1)));
  const data = months.map((month) => {
    const stats = monthStats(month);
    return { month, income: stats.inAll, expense: stats.outAll };
  });
  if (!data.some((item) => item.income || item.expense)) return '';
  const max = Math.max(...data.map((item) => Math.max(item.income, item.expense)), 1);
  const totalIn = data.reduce((sum, item) => sum + item.income, 0);
  const totalOut = data.reduce((sum, item) => sum + item.expense, 0);
  const totalSaved = totalIn - totalOut;
  const yearRate = savingsRatePercent(totalIn, totalOut);
  const hidden = S.settings.prefs.financeValuesHidden;
  const formatFlowAmount = (cents) => (hidden ? 'valor oculto' : brl(cents));
  const summary = data
    .map(
      (item) =>
        `${MESES_L[Number(item.month.slice(5)) - 1]}: receitas ${formatFlowAmount(item.income)}, despesas ${formatFlowAmount(item.expense)}`,
    )
    .join('; ');
  const columns = data.map((item) => {
    const label = MESES_L[Number(item.month.slice(5)) - 1].slice(0, 3);
    return h`<li class="${item.month === ym ? 'is-current' : ''}"><span class="flow-bars" aria-hidden="true"><i
      class="is-income" style="height:${Math.round((item.income / max) * 100)}%"></i><i class="is-expense"
      style="height:${Math.round((item.expense / max) * 100)}%"></i></span><span
      class="flow-label">${label}</span></li>`;
  });
  return h`<section class="card finance-flow-chart"><div
    class="head"><div><h2>${yearMode ? `Balanço de ${year}` : `Últimos ${FLOW_CHART_MONTHS} meses`}</h2><p
    class="small muted">Receitas e despesas lado a lado.</p></div><div class="finance-flow-head-right"><div
    class="seg sm" role="group" aria-label="Período do balanço"><button type="button"
    aria-pressed="${String(!yearMode)}" data-action="fin-flow-range" data-v="6m">6 meses</button><button type="button"
    aria-pressed="${String(yearMode)}" data-action="fin-flow-range" data-v="year">Ano ${year}</button></div><span
    class="flow-legend" aria-hidden="true"><span class="is-income">Receitas</span><span
    class="is-expense">Despesas</span></span></div></div>
    ${
      yearMode
        ? h`<div class="finance-annual-stats">
          <div><span>Receitas no ano</span><b class="fin-income">${money(totalIn)}</b></div>
          <div><span>Despesas no ano</span><b class="fin-expense">${money(totalOut)}</b></div>
          <div><span>Economia anual</span><b class="${totalSaved < 0 ? 'fin-expense' : 'fin-income'}">${totalSaved < 0 ? '−' : ''}${money(Math.abs(totalSaved))}</b></div>
          <div><span>Taxa de economia</span><b>${yearRate === null ? '—' : `${yearRate}%`}</b></div>
        </div>`
        : ''
    }
    <ol class="flow-columns${yearMode ? ' is-year' : ''}" role="img" aria-label="${summary}">${columns}</ol>${
      avgOut !== null && !yearMode
        ? h`<p class="small muted">Média de despesas: <b>${money(avgOut)}</b> por mês.</p>`
        : ''
    }</section>`;
}
