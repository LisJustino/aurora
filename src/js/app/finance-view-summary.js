import { h } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { brl as formatBRL } from '../utils/currency.js';
import { addDays, dayDiff, longDate, MESES_L, pad, shortDate, today } from '../utils/dates.js';
import {
  accountBalanceOn,
  balanceSplit,
  dailyBudgetRoom,
  expenseBudgetByCategory,
  goalMonthlyPlan,
  linkedGoalProgressCents,
  projectedNetAccountBalance,
  savingsRatePercent,
} from '../features/finance/calculations.js';
import { cycleStats, nextPeriodRange } from '../features/cycle/calculations.js';
import { budgetSettingsFor } from '../features/finance/budget-insights.js';
import { hasCurrentCycleDataConsent } from '../services/cycle-consent.js';
import { agendaForMonth as buildAgendaForMonth } from '../features/planning/agenda.js';
import { plural } from './core.js';
import { recList } from './finance-extras.js';
import { areaEmpty, areaOn, brl, cap, expenseTitle, money } from './shell.js';
import { accountSession, S, ui } from './state.js';
import {
  catMeta,
  outMeta,
  isPaid,
  isCredit,
  accById,
  accountDisplayName,
  accName,
  shiftMonth,
  ymLabel,
  netBalance,
  monthStats,
  byCategory,
  cardInfo,
  scheduledInvoicePrincipal,
} from './finance-view-base.js';
import { catChip, accountChip, finRow, monthNav } from './finance-view-parts.js';

// Finanças: aba Resumo
function expenseTrendChart(ym, cur) {
  if (ym > today().slice(0, 7)) {
    return h`<p class="fine finance-trend-empty">Este mês ainda é futuro; não há evolução diária real para mostrar.</p>`;
  }
  const [year, month] = ym.split('-').map(Number);
  const lastDay = cur ? today() : `${ym}-${pad(new Date(year, month, 0).getDate())}`;
  const monthRange = ui.financeTrendRange === 'month';
  const days = monthRange
    ? Array.from({ length: Number(lastDay.slice(8)) }, (_, index) => `${ym}-${pad(index + 1)}`)
    : Array.from({ length: 7 }, (_, index) => addDays(lastDay, index - 6));
  const rangeLabel = monthRange ? 'Despesas do mês' : 'Despesas nos últimos 7 dias';
  const totals = days.map((day) =>
    S.finance.tx
      .filter((transaction) => transaction.type === 'out' && transaction.date === day)
      .reduce((sum, transaction) => sum + transaction.cents, 0),
  );
  const max = Math.max(1, ...totals);
  const selectedDay = days.includes(ui.financeWeekDay) ? ui.financeWeekDay : '';
  const compactAmount = (cents) => {
    if (ui.financeValuesHidden) return '••••';
    const value = cents / 100;
    if (value >= 1_000_000_000)
      return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(value / 1_000_000_000)} bi`;
    if (value >= 1_000_000)
      return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(value / 1_000_000)} mi`;
    if (value >= 1_000)
      return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(value / 1_000)} mil`;
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(
      value,
    );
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
  const [y, m] = ym.split('-').map(Number),
    dim = new Date(y, m, 0).getDate(),
    day = cur ? Number(today().slice(8)) : dim;
  const elapsed = cur ? today() : `${ym}-${pad(dim)}`;
  const seen = st.tx.filter((t) => t.date <= elapsed),
    out = seen.filter((t) => t.type === 'out').reduce((s, t) => s + t.cents, 0),
    income = seen.filter((t) => t.type === 'in').reduce((s, t) => s + t.cents, 0);
  const prevYM = shiftMonth(ym, -1),
    prev = monthStats(prevYM),
    prevDim = new Date(Number(prevYM.slice(0, 4)), Number(prevYM.slice(5)), 0).getDate();
  const prevDay = cur ? Math.min(day, prevDim) : prevDim,
    prevEnd = `${prevYM}-${pad(prevDay)}`;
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
    <div class="stats3"><div><b>${money(avg)}</b><span>Gasto médio por dia até ${day}</span></div>${proj !== null ? h`<div><b>${money(proj)}</b><span>Projeção com base nos dias decorridos</span></div>` : h`<div><b>${money(out)}</b><span>Despesas até o fim do mês</span></div>`}<div><b
      class="${delta !== null && delta > 0 ? 'err' : ''}">${delta === null ? '—' : (delta > 0 ? '+' : '') + delta + '%'}</b><span>vs. mesmo período anterior</span></div></div>
    <p class="small muted">${rate !== null ? (rate >= 0 ? `Você está guardando ${rate}% da receita deste mês.` : `As despesas superaram a receita em ${Math.abs(rate)}%.`) : 'Sem receitas registradas neste mês.'}${
      top
        ? h` Maior gasto: <span
      class="expense-name">${expenseTitle(top[0])}</span> (${money(top[1])}).`
        : ''
    }</p></section>`;
}
const CATEGORY_BAR_LIMIT = 5;
function categoryBars(items, total) {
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
function categoryDonut(items, total) {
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
export const UPCOMING_WINDOW_DAYS = 14;
export function calendarAgenda(ym) {
  const F = S.finance,
    now = today();
  const hidden = S.settings.prefs.financeValuesHidden;
  const amount = (cents) => (hidden ? '' : brl(cents));
  let bills = [],
    invoices = [];
  if (areaOn('finances') && F.accounts.length) {
    bills = F.tx
      .filter((t) => t.type === 'out' && !isPaid(t) && t.date.startsWith(`${ym}-`) && !isCredit(accById(t.accountId)))
      .map((t) => ({ date: t.date, label: t.desc || t.category || 'Despesa', amount: amount(t.cents) }));
    invoices = F.accounts.filter(isCredit).flatMap((card) => {
      const info = cardInfo(card);
      const pending = Math.max(0, -accountBalanceOn(card, F.tx, now) - scheduledInvoicePrincipal(card.id));
      return info.due && info.due.startsWith(`${ym}-`) && pending > 0
        ? [{ date: info.due, label: `Fatura ${accountDisplayName(card)}`, amount: amount(pending) }]
        : [];
    });
  }
  const showCycle =
    !ui.preview &&
    !S.settings.prefs.sample &&
    !S.settings.prefs.cycleDiscreet &&
    areaOn('cycle') &&
    hasCurrentCycleDataConsent(accountSession?.user);
  const cycleRange = showCycle ? nextPeriodRange(cycleStats(S.cycleLog, S.cycle, now)) : null;
  return buildAgendaForMonth(ym, { bills, invoices, cycleRange });
}
export function upcomingDueItems() {
  const F = S.finance,
    now = today(),
    limit = addDays(now, UPCOMING_WINDOW_DAYS);
  const bills = F.tx
    .filter((t) => t.type === 'out' && !isPaid(t) && t.date <= limit && !isCredit(accById(t.accountId)))
    .map((t) => ({
      key: `tx-${t.id}`,
      date: t.date,
      label: t.desc || t.category || 'Despesa',
      cents: t.cents,
      kind: 'bill',
    }));
  const invoices = F.accounts.filter(isCredit).flatMap((card) => {
    const info = cardInfo(card);
    const pending = Math.max(0, -accountBalanceOn(card, F.tx, now) - scheduledInvoicePrincipal(card.id));
    return info.due && info.due <= limit && pending > 0
      ? [
          {
            key: `card-${card.id}`,
            date: info.due,
            label: `Fatura ${accountDisplayName(card)}`,
            cents: pending,
            kind: 'invoice',
          },
        ]
      : [];
  });
  return [...bills, ...invoices].sort((a, b) => a.date.localeCompare(b.date) || b.cents - a.cents);
}
function finProximos() {
  const items = upcomingDueItems();
  if (!items.length) {
    return h`<section class="surface-open finance-upcoming"><div
      class="head"><div><h2>A vencer em ${UPCOMING_WINDOW_DAYS} dias</h2></div></div><p
      class="small muted">Nada pendente para os próximos ${UPCOMING_WINDOW_DAYS} dias.</p></section>`;
  }
  const shown = items.slice(0, 4),
    total = items.reduce((sum, item) => sum + item.cents, 0);
  return h`<section class="surface-open finance-upcoming"><div
    class="head"><div><h2>A vencer em ${UPCOMING_WINDOW_DAYS} dias</h2><p
    class="small muted">${items.length} ${plural(items.length, 'compromisso', 'compromissos')} · ${money(total)}</p></div><button
    class="btn ghost sm" data-action="fin-go" data-t="lancamentos" data-f="pendentes"
    data-clear-fin-filters>Ver pendentes</button></div>
    <ul class="list finance-upcoming-list">${shown.map((item) => {
      const days = dayDiff(item.date, today());
      const when =
        days < 0
          ? h`<span class="badge bad">Atrasado</span>`
          : days === 0
            ? h`<span class="badge warn">Hoje</span>`
            : h`<span class="small muted">${shortDate(item.date)}</span>`;
      return h`<li class="finance-upcoming-item"><span class="grow"><span
        class="ttl expense-name">${item.label}</span></span>${when}<b>${money(item.cents)}</b></li>`;
    })}</ul>
    ${
      items.length > shown.length
        ? h`<p
      class="small muted">+ ${items.length - shown.length} ${plural(items.length - shown.length, 'outro', 'outros')} nos próximos ${UPCOMING_WINDOW_DAYS} dias.</p>`
        : ''
    }</section>`;
}
function finLimitesAtencao(ym) {
  const F = S.finance,
    totals = Object.fromEntries(expenseBudgetByCategory(F.tx, ym, today()).total);
  const alerts = Object.entries(F.budgets || {})
    .map(([name, budget]) => ({
      name,
      limit: budget.cents || 0,
      spent: totals[name] || 0,
      ...budgetSettingsFor(S.settings.prefs.financeBudgetSettings, name),
    }))
    .filter((row) => row.limit > 0 && (row.pinned || (row.spent / row.limit) * 100 >= row.alertPct))
    .sort((a, b) => b.spent / b.limit - a.spent / a.limit)
    .slice(0, 3);
  if (!alerts.length) return '';
  return h`<section class="surface-open finance-limit-alerts"><div
    class="head"><div><h2>Limites em atenção</h2></div><button class="btn ghost sm" data-action="fin-go"
    data-t="planejamento" data-sub="limites">Ver limites</button></div>
    <ul class="list finance-limit-alert-list">${alerts.map((row) => {
      const over = row.spent > row.limit,
        meta = outMeta(row.name);
      return h`<li><span class="finance-limit-alert-row">${catChip(meta)}<span class="grow"><span
        class="ttl expense-name">${expenseTitle(row.name)}</span><span class="meta2">${
          over
            ? h`<span
        class="m-bad">acima em ${money(row.spent - row.limit)}</span>`
            : h`restam ${money(row.limit - row.spent)}`
        } · ${money(row.spent)} de ${money(row.limit)}</span>${budBar(row.spent, row.limit)}</span></span></li>`;
    })}</ul></section>`;
}
export function finQuickEntry() {
  if (!S.finance.accounts.length) return '';
  return h`<form class="card finance-quick-entry" data-form="finance-quick-add" aria-label="Lançamento rápido">
    <div class="finance-quick-row">
      <span class="finance-quick-icon" aria-hidden="true">${icon('sparkles', 16)}</span>
      <input id="finance-quick-input" type="text" maxlength="120" autocomplete="off"
        placeholder="Lançamento rápido: mercado 85,50 · +salario 3200 · uber 24 ontem cartao #viagem"
        aria-label="Lançamento rápido por texto" aria-describedby="finance-quick-preview">
      <button type="submit" class="btn sm primary" disabled>Lançar</button>
    </div>
    <p id="finance-quick-preview" class="finance-quick-preview" data-state="idle" aria-live="polite">Ex.: mercado 85,50 · +salario 3200 · uber 24 ontem cartao #trabalho</p>
  </form>`;
}
export function finResumo() {
  const F = S.finance,
    ym = ui.finMonth,
    st = monthStats(ym),
    cur = ym === today().slice(0, 7),
    bal = netBalance();
  const [forecastYear, forecastMonth] = today().slice(0, 7).split('-').map(Number);
  const forecastThrough = `${today().slice(0, 7)}-${pad(new Date(forecastYear, forecastMonth, 0).getDate())}`;
  const forecastInvoices = F.accounts.filter(isCredit).map((card) => ({
    dueDate: cardInfo(card).due,
    cents: Math.max(0, -accountBalanceOn(card, F.tx, today()) - scheduledInvoicePrincipal(card.id)),
  }));
  const forecast = projectedNetAccountBalance(F.accounts, F.tx, forecastThrough, forecastInvoices);
  const result = st.inAll - st.outAll;
  const balanceParts = balanceSplit(F.accounts, F.tx);
  const savingsRate = savingsRatePercent(st.inAll, st.outAll);
  const prevStats = monthStats(shiftMonth(ym, -1));
  const resultDiff = result - (prevStats.inAll - prevStats.outAll);
  const resultDelta =
    prevStats.inAll || prevStats.outAll
      ? h`<span class="finance-result-delta ${resultDiff < 0 ? 'is-negative' : ''}">${resultDiff === 0 ? 'Igual ao mês anterior' : h`${resultDiff > 0 ? '+' : '−'}${money(Math.abs(resultDiff))} vs. mês anterior`}</span>`
      : '';
  const cats = byCategory(st.tx, 'out'),
    totOut = st.outAll;
  const attentionLimits = finLimitesAtencao(ym);
  const attentionCards = finCartoesAtencao();
  const goalFocus = finObjetivoFoco();
  const recentDescription = cur ? 'Mês atual · até hoje.' : `Mês selecionado · ${ymLabel(ym)}.`;
  const flowMax = Math.max(st.inAll, st.outAll, 1);
  const recents = st.tx
    .filter((transaction) => !cur || transaction.date <= today())
    .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0))
    .slice(0, 5);
  return h`${monthNav()}
    <section class="fin-hero" aria-label="Saldo atual das contas">
      <div class="fin-hero-main"><div><p class="fh-l">Saldo atual nas contas</p><p
        class="fh-v ${bal < 0 ? 'neg' : ''}">${money(bal)}</p><p
        class="fh-context">${balanceParts.hasSaved ? h`Disponível ${money(balanceParts.availableCents)} · guardado ${money(balanceParts.savedCents)}. Sem compras no cartão.` : 'Saldo real disponível, sem incluir compras no cartão.'}</p></div><div
        class="fin-hero-actions"><button class="btn sm"
        data-action="tx-new-in">${icon('plus', 16)}Receita</button><button class="btn sm primary"
        data-action="tx-new">${icon('plus', 16)}Despesa</button><button class="btn sm"
        data-action="tx-bulk">${icon('list', 16)}Vários</button></div></div>
      <div class="finance-projection">${
        cur
          ? h`<p
        class="section-kicker">Estimativa até o fim do mês</p><b>${money(forecast)}</b><p>Estimativa, não o saldo atual.</p><div
        class="finance-projection-footer"><details
        class="finance-projection-note"><summary>Como é calculada${icon('chevDown', 14)}</summary><p>Considera que os compromissos do mês serão pagos. Compras futuras no cartão não entram.</p></details><button
        type="button" class="btn ghost sm" data-action="fin-go" data-t="relatorios"
        data-sub="projecao">Projeção 30/60/90d</button></div>`
          : h`<p
        class="section-kicker">Mês selecionado</p><b>${cap(ymLabel(ym))}</b><p>O saldo acima é o saldo atual das contas.</p>`
      }</div>
      ${cur ? finGastoDiario(ym) : ''}
    </section>
    ${finQuickEntry()}
    <section class="finance-month-snapshot" aria-labelledby="finance-month-title">
      <div class="finance-month-heading"><div><h2 id="finance-month-title">Resumo do mês</h2></div><p
        class="small muted">${cap(ymLabel(ym))}</p></div>
      ${
        st.inAll + st.outAll > 0
          ? h`<div class="finance-cashflow-meter" aria-hidden="true">
          <div class="finance-cashflow-labels">
            <span class="is-income"><i></i>Entradas · ${Math.round((st.inAll / (st.inAll + st.outAll)) * 100)}%</span>
            <span class="is-expense"><i></i>Saídas · ${Math.round((st.outAll / (st.inAll + st.outAll)) * 100)}%</span>
          </div>
          <div class="finance-cashflow-bar">
            <span class="finance-cashflow-in" style="width:${Math.round((st.inAll / (st.inAll + st.outAll)) * 100)}%"></span>
            <span class="finance-cashflow-out" style="width:${Math.round((st.outAll / (st.inAll + st.outAll)) * 100)}%"></span>
          </div>
        </div>`
          : ''
      }
      <div class="fh-row">
        <button type="button" class="finance-summary-stat is-income" data-action="fin-go" data-t="lancamentos"
          data-f="in" data-clear-fin-filters aria-label="Ver receitas lançadas no mês"><span
          class="finance-summary-icon"
          aria-hidden="true">${icon('plus', 16)}</span><span>Receitas</span><b>${money(st.inAll)}</b><span
          class="finance-flow-track" aria-hidden="true"><i
          style="width:${Math.round((st.inAll / flowMax) * 100)}%"></i></span><small>${money(st.inPaid)} recebidas</small></button>
        <button type="button" class="finance-summary-stat is-expense" data-action="fin-go" data-t="lancamentos"
          data-f="out" data-clear-fin-filters aria-label="Ver despesas lançadas no mês"><span
          class="finance-summary-icon"
          aria-hidden="true">${icon('arrowDown', 16)}</span><span>Despesas</span><b>${money(st.outAll)}</b><span
          class="finance-flow-track" aria-hidden="true"><i
          style="width:${Math.round((st.outAll / flowMax) * 100)}%"></i></span><small>${money(st.outPaid)} pagas · ${money(st.outPending)} pendentes</small></button>
        <button type="button" class="finance-summary-stat is-result${result < 0 ? ' is-negative' : ''}"
          data-action="fin-go" data-t="lancamentos" data-f="todos" data-clear-fin-filters
          aria-label="Ver lançamentos do mês para conferir o resultado"><span class="finance-summary-icon"
          aria-hidden="true">${icon('pie', 16)}</span><span>Resultado do mês</span><b>${money(result)}</b><small>${savingsRate === null ? 'Receitas menos despesas' : savingsRate >= 0 ? `Você guardou ${savingsRate}% da receita` : `Despesas ${Math.abs(savingsRate)}% acima da receita`}${resultDelta}</small></button>
      </div>
    </section>
    ${
      cur || attentionLimits || attentionCards || goalFocus
        ? h`<div
      class="fin-overview-grid fin-overview-attention">${cur ? finProximos() : ''}${attentionLimits}${attentionCards}${goalFocus}</div>`
        : ''
    }
    <div class="fin-overview-grid">
      <section class="surface-open finance-category-breakdown"><div
        class="head"><div><h2>Despesas por categoria</h2></div><button class="btn ghost sm" data-action="fin-go"
        data-t="relatorios" data-sub="categorias">Relatórios</button></div>
        ${
          cats.length
            ? h`${categoryDonut(cats, totOut)}${categoryBars(cats, totOut)}`
            : areaEmpty(
                'Nenhuma despesa neste mês.',
                'Quando houver um lançamento, a divisão por categoria aparecerá aqui.',
                h`<button
          type="button" class="btn primary"
          data-action="tx-new">${icon('plus', 16)}Registrar despesa</button>`,
                'pie',
                'h3',
              )
        }</section>
      <section class="surface-open finance-recent"><div class="head"><div><h2>Últimos lançamentos</h2><p
        class="small muted">${recentDescription}</p></div><button class="btn ghost sm" data-action="fin-go"
        data-t="lancamentos">Ver todos</button></div>${
          recents.length
            ? h`<ul
        class="list">${recents.map((t) => finRow(t, { showDate: true }))}</ul>`
            : areaEmpty(
                'Nenhum lançamento neste mês.',
                'Quando registrar algo, os lançamentos recentes aparecerão aqui.',
                h`<button
        type="button" class="btn primary"
        data-action="tx-new">${icon('plus', 16)}Criar primeiro lançamento</button>`,
                'list',
                'h3',
              )
        }</section>
    </div>
    `;
}
function finGastoDiario(ym) {
  const room = dailyBudgetRoom(S.finance.budgets, S.finance.tx, ym, today());
  if (!room.hasLimits) {
    return h`<div class="finance-daily-room is-empty"><p
      class="section-kicker">Pode gastar por dia</p><p>Defina limites por categoria para ver quanto ainda cabe em cada dia.</p><button
      type="button" class="btn ghost sm" data-action="fin-go" data-t="planejamento" data-sub="limites">Definir limites</button></div>`;
  }
  if (!room.perDayCents) {
    return h`<div class="finance-daily-room is-over"><p
      class="section-kicker">Pode gastar por dia</p><b>${money(0)}</b><p>${room.overCents ? h`Os limites já passaram ${money(room.overCents)}.` : 'Os limites do mês já foram usados.'}</p></div>`;
  }
  return h`<div class="finance-daily-room"><p
    class="section-kicker">Pode gastar por dia</p><b>${money(room.perDayCents)}</b><p>Restam ${money(room.remainingCents)} nos limites, para ${room.daysLeft} ${plural(room.daysLeft, 'dia', 'dias')}.</p></div>`;
}
function finCartoesAtencao() {
  const F = S.finance;
  const alerts = F.accounts
    .filter((card) => isCredit(card) && card.limitCents > 0)
    .map((card) => ({ card, info: cardInfo(card) }))
    .filter(({ card, info }) => info.used / card.limitCents >= 0.8)
    .sort((a, b) => b.info.used / b.card.limitCents - a.info.used / a.card.limitCents)
    .slice(0, 3);
  if (!alerts.length) return '';
  return h`<section class="surface-open finance-card-alerts"><div
    class="head"><div><h2>Limite do cartão</h2></div><button class="btn ghost sm" data-action="fin-go"
    data-t="contas" data-sub="cartoes">Ver cartões</button></div>
    <ul class="list finance-limit-alert-list">${alerts.map(
      ({ card, info }) => h`<li><span
      class="finance-limit-alert-row">${accountChip(card)}<span class="grow"><span
      class="ttl">${accountDisplayName(card)}</span><span class="meta2">${
        info.used >= card.limitCents
          ? h`<span
      class="m-bad">limite atingido</span>`
          : h`disponível ${money(info.avail ?? 0)}`
      } · ${money(info.used)} de ${money(card.limitCents)}</span>${budBar(info.used, card.limitCents)}</span></span></li>`,
    )}</ul></section>`;
}
export function goalPlanLine(goal, savedCents) {
  const plan = goalMonthlyPlan(goal, savedCents, today());
  if (plan.complete) return '';
  if (plan.overdue)
    return h`<span class="small goal-plan is-late">Prazo vencido · faltam ${money(plan.remainingCents)}.</span>`;
  if (!plan.perMonthCents)
    return h`<span
      class="small muted goal-plan">Faltam ${money(plan.remainingCents)}. Defina um prazo para ver quanto guardar por mês.</span>`;
  return h`<span
    class="small goal-plan">Faltam ${money(plan.remainingCents)} · guarde cerca de <b>${money(plan.perMonthCents)}</b> por mês, durante ${plan.months} ${plural(plan.months, 'mês', 'meses')}.</span>`;
}
function finObjetivoFoco() {
  const F = S.finance;
  const open = (F.goals || [])
    .map((goal) => ({ goal, saved: linkedGoalProgressCents(goal, F.accounts, F.tx) }))
    .filter(({ goal, saved }) => goal.targetCents > 0 && saved < goal.targetCents);
  if (!open.length) return '';
  open.sort(
    (a, b) =>
      (a.goal.deadline ? 0 : 1) - (b.goal.deadline ? 0 : 1) ||
      (a.goal.deadline || '').localeCompare(b.goal.deadline || '') ||
      b.saved / b.goal.targetCents - a.saved / a.goal.targetCents,
  );
  const { goal, saved } = open[0];
  const percent = Math.min(100, Math.round((saved / goal.targetCents) * 100));
  return h`<section class="surface-open finance-goal-focus"><div class="head"><div><p
    class="section-kicker">Objetivo em foco</p><h2 class="expense-name">${goal.name}</h2></div><button
    class="btn ghost sm" data-action="fin-go" data-t="planejamento" data-sub="objetivos">Ver objetivos</button></div>
    <div class="row budget-total-row"><b>${percent}%</b><span
      class="small muted">${money(saved)} de ${money(goal.targetCents)}</span></div>
    <div class="bar goal-progress" role="progressbar" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100"
      aria-label="Progresso de ${goal.name}"><span style="width:${percent}%"></span></div>
    ${goalPlanLine(goal, saved)}
    <p class="small muted">${goal.deadline ? `Prazo: ${shortDate(goal.deadline)}.` : 'Sem prazo definido.'}${open.length > 1 ? ` Mais ${open.length - 1} ${plural(open.length - 1, 'objetivo', 'objetivos')} em andamento.` : ''}</p></section>`;
}
export function finFixas() {
  const all = [...recList()].sort((a, b) => Number(a.paused) - Number(b.paused) || a.day - b.day);
  const active = all.filter((r) => !r.paused);
  const out = active.filter((r) => r.type === 'out').reduce((t, r) => t + r.cents, 0),
    inc = active.filter((r) => r.type === 'in').reduce((t, r) => t + r.cents, 0);
  return h`<section class="card finance-fixas" aria-labelledby="fin-fixas-title"><div class="head"><div><h2
    id="fin-fixas-title">Lançamentos fixos</h2><p
    class="small muted">${active.length ? h`${active.length} ${plural(active.length, 'ativo', 'ativos')}: ${money(out)} em despesas${inc ? h` e ${money(inc)} em receitas` : ''} por mês.` : 'Acompanhe contas e receitas que se repetem todo mês.'}</p></div><div class="row finance-fixas-actions"><button
    type="button" class="btn sm primary" data-action="tx-new-fixed">${icon('plus', 15)}Nova fixa</button><button
    type="button" class="btn ghost sm" data-action="rec-list">${icon('repeat', 15)}Gerenciar</button></div></div>${
      all.length
        ? h`<ul class="list finance-fixas-list">${all.map((r) => {
            const meta = catMeta({ type: r.type, category: r.category });
            const title = r.type === 'out' ? expenseTitle(r.desc || r.category) : r.desc || r.category;
            return h`<li class="fr${r.paused ? ' pend' : ''}"><button type="button" class="fr-main"
              data-action="rec-edit" data-id="${r.id}" aria-label="Editar lançamento fixo ${title}">${catChip(meta)}<span
              class="grow"><span class="ttl ${r.type === 'out' ? 'expense-name' : ''}">${title}${
                r.paused ? h` <span class="badge">Pausada</span>` : ''
              }</span><span class="meta2">Todo dia ${r.day} · ${accName(r.accountId)} · ${expenseTitle(r.category)}</span></span><span
              class="amt ${r.type}">${r.type === 'in' ? '+' : '−'}${money(r.cents)}</span>${icon('chevRight', 16)}</button></li>`;
          })}</ul>`
        : areaEmpty(
            'Nenhum lançamento fixo cadastrado.',
            'Configure despesas ou receitas mensais para acompanhá-las direto por aqui.',
            h`<button type="button" class="btn primary"
              data-action="tx-new-fixed">${icon('plus', 16)}Criar lançamento fixo</button>`,
            'repeat',
            'h3',
          )
    }</section>`;
}
export const budBar = (spent, lim) => {
  const pc = lim ? Math.min(100, Math.round((spent / lim) * 100)) : 0,
    cls = spent > lim ? 'over' : pc >= 80 ? 'near' : '';
  return h`<div class="bar ${cls}" role="progressbar" aria-valuenow="${pc}" aria-valuemin="0" aria-valuemax="100"><span
    style="width:${pc}%"></span></div>`;
};
