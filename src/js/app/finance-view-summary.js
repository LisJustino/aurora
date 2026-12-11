import { h } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { addDays, dayDiff, MESES_L, shortDate, today } from '../utils/dates.js';
import { halfSun } from '../utils/half-sun.js';
import { brl as formatBRL } from '../utils/currency.js';
import {
  dailyBudgetRoom,
  expenseBudgetByCategory,
  goalMonthlyPlan,
  linkedGoalProgressCents,
} from '../features/finance/calculations.js';
import { cycleStats, nextPeriodRange } from '../features/cycle/calculations.js';
import { hasCurrentCycleDataConsent } from '../services/cycle-consent.js';
import { agendaForMonth as buildAgendaForMonth } from '../features/planning/agenda.js';
import { plural } from './core.js';
import { recList } from './finance-extras.js';
import { areaEmpty, areaOn, areaPageTitle, brl, expenseTitle, money } from './shell.js';
import { accountSession, S, ui } from './state.js';
import {
  catMeta,
  outMeta,
  byCategory,
  netBalance,
  shiftMonth,
  isPaid,
  isCredit,
  accById,
  accountDisplayName,
  accName,
  monthStats,
  cardInfo,
  scheduledInvoicePrincipal,
} from './finance-view-base.js';
import { catChip, accountChip, finRow } from './finance-view-parts.js';
import { finRitmo, monthlyFlowChart } from './finance-view-charts.js';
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
      category: t.category,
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
  // A visão é sempre do mês atual; os outros meses ficam em Movimentações.
  const ym = today().slice(0, 7),
    st = monthStats(ym);
  const attentionCards = finCartoesAtencao();
  const goalFocus = finObjetivoFoco();
  const recentDescription = 'Mês atual · até hoje.';
  const recents = st.tx
    .filter((transaction) => transaction.date <= today())
    .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0))
    .slice(0, 5);
  // A visão do mês segue a tela de exemplo (finance-view-month.js); embaixo ficam cartões, objetivo, contas e
  // os últimos lançamentos. O seletor de mês, o campo rápido e o resumo antigo saíram: o "+" lança, e os
  // meses anteriores ficam em Movimentações.
  return h`${finMonthOverview()}
    ${finMonthUpcoming(upcomingDueItems())}
    ${
      attentionCards || goalFocus
        ? h`<div class="fin-overview-grid fin-overview-attention">${attentionCards}${goalFocus}</div>`
        : ''
    }
    ${accountsSection}
    <div class="fin-overview-grid">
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

// ---------- Mês (como na tela de exemplo) ----------
const monthName = (ym) => MESES_L[Number(ym.slice(5, 7)) - 1] || '';
const dayMonth = (key) => `${Number(key.slice(8, 10))} de ${monthName(key)}`;

// "R$ 7.045" grande e ",10" menor, como no exemplo.
function balanceValue(cents) {
  if (ui.financeValuesHidden) return h`<span aria-label="Valor oculto">••••</span>`;
  const text = formatBRL(cents);
  const comma = text.lastIndexOf(',');
  return comma < 0 ? h`${text}` : h`${text.slice(0, comma)}<small>${text.slice(comma)}</small>`;
}
function spentUntil(month, lastDay) {
  return byCategory(
    S.finance.tx.filter((t) => t.date.startsWith(month) && Number(t.date.slice(8, 10)) <= lastDay),
    'out',
  ).reduce((sum, [, cents]) => sum + cents, 0);
}
function dot(color, iconName) {
  return h`<span class="screen-dot" style="--dot:${color}" aria-hidden="true">${icon(iconName, 18)}</span>`;
}

// Cabeçalho igual ao das outras abas (data e "Finanças"); o saldo vem logo abaixo.
export function finMonthHead() {
  const hidden = ui.financeValuesHidden;
  const eye = h`<button type="button" class="screen-pill fin-eye" data-action="finance-values-toggle"
    aria-pressed="${String(hidden)}" aria-label="${hidden ? 'Mostrar valores' : 'Esconder valores'}">${icon(
      hidden ? 'eyeOff' : 'eye',
      18,
    )}</button>`;
  return h`${areaPageTitle('financas', 'Finanças', eye)}<section class="fin-balance" aria-label="Saldo nas contas"><p
    class="fin-balance-label">Saldo nas contas</p><p class="fin-balance-value">${balanceValue(netBalance())}</p></section>`;
}

export function finMonthOverview() {
  const now = today();
  const month = now.slice(0, 7);
  const [year, monthNumber] = month.split('-').map(Number);
  const lastDay = new Date(year, monthNumber, 0).getDate();
  const endLabel = `${lastDay} de ${monthName(month)}`;
  const stats = monthStats(month);
  const room = dailyBudgetRoom(S.finance.budgets, S.finance.tx, month, now);
  const daysLeft = lastDay - Number(now.slice(8, 10)) + 1;
  // Com limites: livre = o que sobra nos limites. Sem limites: o que entrou menos o que saiu no mês.
  const free = room.hasLimits ? room.remainingCents : Math.max(0, stats.inAll - stats.outAll);
  const sunValue = room.hasLimits ? room.spentCents : stats.outAll;
  const sunTotal = room.hasLimits ? room.limitCents : stats.inAll;
  const perDay = room.hasLimits ? room.perDayCents : daysLeft > 0 ? Math.floor(free / daysLeft) : 0;
  const over = room.hasLimits && room.overCents > 0;
  const sunCard = h`<section class="card fin-sun-card" aria-label="O mês até agora">${halfSun({
    value: sunValue,
    total: sunTotal || 1,
    size: 'lg',
    color: over ? 'var(--screen-bad)' : 'var(--area-finances)',
    big: over ? brl(room.overCents) : brl(free),
    small: over ? 'acima dos limites do mês' : `livres até ${endLabel}`,
    label: over ? `Os limites do mês passaram ${brl(room.overCents)}.` : `${brl(free)} livres até ${endLabel}.`,
    className: 'fin-sun',
  })}<div class="fin-split"><div class="fin-tile is-spent"><span>Gasto no mês</span><b>${money(stats.outAll)}</b></div><div
    class="fin-tile"><span>Por dia, até o fim</span><b>${money(perDay)}</b></div></div>${
      room.hasLimits
        ? ''
        : h`<button type="button" class="fin-sun-hint" data-action="fin-go" data-t="planejamento" data-sub="limites">Definir
      limites por categoria</button>`
    }</section>`;

  // Frase do mês: comparado com o mês anterior até o mesmo dia.
  const today_ = Number(now.slice(8, 10));
  const previous = shiftMonth(month, -1);
  const spentNow = spentUntil(month, today_);
  const spentBefore = spentUntil(previous, today_);
  let insight = '';
  if (spentBefore > 0 && spentNow > 0) {
    const diff = Math.round(((spentNow - spentBefore) / spentBefore) * 100);
    const less = diff < 0;
    insight = h`<p class="screen-insight" style="--tint-ink:${less ? 'var(--area-habits)' : 'var(--screen-cacau)'}">${icon(
      'trendUp',
      18,
    )}<span>${
      diff === 0
        ? h`Você gastou <b>o mesmo</b> que em ${monthName(previous)} até este dia do mês.`
        : h`Você gastou <b>${Math.abs(diff)}% ${less ? 'menos' : 'mais'}</b> que em ${monthName(previous)} até este dia do mês.`
    }</span></p>`;
  }

  // Para onde foi: categorias do mês com a barra do limite (ou da maior categoria, sem limite).
  const totals = expenseBudgetByCategory(S.finance.tx, month, now).total;
  const top = totals[0]?.[1] || 1;
  const categories = totals.slice(0, 5).map(([name, cents]) => {
    const meta = outMeta(name);
    const limit = S.finance.budgets?.[name]?.cents || 0;
    const width = Math.min(100, Math.round((cents / (limit || top)) * 100));
    const overLimit = limit > 0 && cents > limit;
    return h`<li class="fin-line"><span>${dot(meta.c, meta.i)}</span><div class="fin-line-main"><span
      class="fin-line-title">${expenseTitle(name)}</span><span class="fin-bar" aria-hidden="true"><i
      style="--w:${width}%;--bg:${overLimit ? 'var(--screen-bad)' : meta.c}"></i></span></div><span class="fin-line-value"><span
      class="${overLimit ? 'is-over' : ''}">${money(cents)}</span>${limit ? h`<small>de ${money(limit)}</small>` : ''}</span></li>`;
  });
  return h`${sunCard}${insight}
    <div class="screen-sec"><h2 id="fin-where-title">Para onde foi</h2><button type="button" class="screen-sec-link"
      data-action="fin-go" data-t="relatorios" data-sub="categorias">Categorias</button></div>
    <section class="card fin-lines" aria-labelledby="fin-where-title">${
      categories.length ? h`<ul>${categories}</ul>` : h`<p class="fin-lines-empty">Nenhuma despesa neste mês ainda.</p>`
    }</section>`;
}

export function finMonthUpcoming(items) {
  const now = today();
  const shown = items.slice(0, 4);
  const when = (date) => {
    const days = dayDiff(date, now);
    if (days < 0) return `Atrasada desde ${dayMonth(date)}`;
    if (days === 0) return 'Vence hoje';
    if (days === 1) return `Amanhã, ${dayMonth(date)}`;
    return `Em ${days} dias, ${dayMonth(date)}`;
  };
  return h`<div class="screen-sec"><h2 id="fin-upcoming-title">A vencer</h2>${
    items.length > shown.length
      ? h`<button type="button" class="screen-sec-link" data-action="fin-go" data-t="lancamentos" data-f="pendentes"
      data-clear-fin-filters>Ver todas</button>`
      : ''
  }</div>
    <section class="card fin-lines" aria-labelledby="fin-upcoming-title">${
      shown.length
        ? h`<ul>${shown.map((item) => {
            const meta = item.kind === 'invoice' ? { c: 'var(--screen-cacau)', i: 'card' } : outMeta(item.category);
            const late = dayDiff(item.date, now) < 0;
            return h`<li class="fin-line"><span>${dot(meta.c, meta.i)}</span><div class="fin-line-main"><span
              class="fin-line-title">${expenseTitle(item.label)}</span><span
              class="fin-line-sub${late ? ' is-over' : ''}">${when(item.date)}</span></div><span
              class="fin-line-value">${money(item.cents)}</span></li>`;
          })}</ul>`
        : h`<p class="fin-lines-empty">Nada para pagar nos próximos dias.</p>`
    }</section>`;
}
