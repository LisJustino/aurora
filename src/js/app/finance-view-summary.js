import { h } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { addDays, dayDiff, pad, shortDate, today } from '../utils/dates.js';
import {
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
import { categoryBars, categoryDonut, finRitmo, monthlyFlowChart } from './finance-view-charts.js';
export { finRitmo, monthlyFlowChart };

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
      const pending = Math.max(0, info.currentDueCents - scheduledInvoicePrincipal(card.id));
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
    const pending = Math.max(0, info.currentDueCents - scheduledInvoicePrincipal(card.id));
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
        placeholder="Ex.: mercado 85,50"
        aria-label="Lançamento rápido por texto" aria-describedby="finance-quick-preview">
      <button type="submit" class="btn sm primary" disabled>Lançar</button>
    </div>
    <p id="finance-quick-preview" class="finance-quick-preview" data-state="idle" aria-live="polite">Use + para receita, “ontem” para a data e #etiquetas.</p>
  </form>`;
}
export function finResumo(accountsSection = '') {
  const F = S.finance,
    ym = ui.finMonth,
    st = monthStats(ym),
    cur = ym === today().slice(0, 7),
    bal = netBalance();
  const [forecastYear, forecastMonth] = today().slice(0, 7).split('-').map(Number);
  const forecastThrough = `${today().slice(0, 7)}-${pad(new Date(forecastYear, forecastMonth, 0).getDate())}`;
  const forecastInvoices = F.accounts.filter(isCredit).map((card) => {
    const info = cardInfo(card);
    return {
      dueDate: info.due,
      cents: Math.max(0, info.currentDueCents - scheduledInvoicePrincipal(card.id)),
    };
  });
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
          style="width:${Math.round((st.outAll / flowMax) * 100)}%"></i></span><small>${money(st.outPaid)} pagas · ${money(st.outPending)} pendentes${st.outAll - st.outPaid - st.outPending > 0 ? h` · ${money(st.outAll - st.outPaid - st.outPending)} no cartão` : ''}</small></button>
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
    ${accountsSection}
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
                'Os lançamentos recentes aparecem aqui.',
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
        info.overLimitCents > 0
          ? h`<span class="m-bad">ultrapassado em ${money(info.overLimitCents)}</span>`
          : info.used >= card.limitCents
            ? h`<span class="m-bad">limite atingido</span>`
            : h`disponível ${money(info.avail ?? 0)}`
      } · ${money(info.used)} de ${money(card.limitCents)}${
        info.futureCommittedCents > 0 ? h` · ${money(info.futureCommittedCents)} em parcelas futuras` : ''
      }</span>${budBar(info.used, card.limitCents)}</span></span></li>`,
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
