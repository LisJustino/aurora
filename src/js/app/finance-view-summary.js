import { h } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { addDays, dayDiff, MESES_L, today, ymLabel } from '../utils/dates.js';
import { halfSun } from '../utils/half-sun.js';
import { brl as formatBRL } from '../utils/currency.js';
import {
  dailyBudgetRoom,
  expenseBudgetByCategory,
  goalMonthlyPlan,
  linkedGoalProgressCents,
} from '../features/finance/calculations.js';
import { ACCOUNT_TYPES } from '../features/finance/accounts.js';
import { cycleStats, nextPeriodRange } from '../features/cycle/calculations.js';
import { hasCurrentCycleDataConsent } from '../services/cycle-consent.js';
import { agendaForMonth as buildAgendaForMonth } from '../features/planning/agenda.js';
import { bankCardStyle, BANKS, OTHER_BANK, plural } from './core.js';
import { recList } from './finance-extras.js';
import { areaEmpty, areaOn, areaPageTitle, brl, cap, expenseTitle, money } from './shell.js';
import { accountSession, S, ui } from './state.js';
import { finMonthRange, finStartDay, thisFinMonth } from './finance-period.js';
import { financeMonthDays } from '../features/finance/period.js';
import {
  catMeta,
  outMeta,
  byCategory,
  netBalance,
  shiftMonth,
  isPaid,
  isCredit,
  accById,
  accBalance,
  accountDisplayName,
  accName,
  monthStats,
  cardInfo,
  scheduledInvoicePrincipal,
} from './finance-view-base.js';
import { accountChip, catChip, finRow } from './finance-view-parts.js';
import { finRitmo, monthlyFlowChart } from './finance-view-charts.js';
import { finFixedSuggestions, monthBudgetNotice } from './finance-month-plans.js';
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
    .map((t) => {
      const rec = t.recId ? recList().find((r) => r.id === t.recId) : null;
      return {
        key: `tx-${t.id}`,
        date: t.date,
        label: t.desc || t.category || 'Despesa',
        category: t.category,
        cents: t.cents,
        kind: 'bill',
        ...(rec?.payCode ? { recId: rec.id } : {}),
      };
    });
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
export function finResumo() {
  // A visão segue o mês escolhido nas setas (o mesmo de Movimentações e Relatórios); o saldo do topo é sempre o de hoje.
  const now = today(),
    current = thisFinMonth(),
    ym = ui.finMonth || current,
    isCurrent = ym === current,
    isFuture = ym > current,
    st = monthStats(ym);
  const recentTitle = isCurrent
    ? 'Últimos lançamentos'
    : isFuture
      ? `Previstos para ${monthName(ym)}`
      : `Lançamentos de ${monthName(ym)}`;
  const recentDescription = isCurrent
    ? 'Mês atual · até hoje.'
    : isFuture
      ? 'Os primeiros do mês.'
      : 'Os mais recentes do mês.';
  const recents = st.tx
    .filter((transaction) => !isCurrent || transaction.date <= now)
    .sort((a, b) =>
      isFuture
        ? a.date.localeCompare(b.date) || (a.createdAt || 0) - (b.createdAt || 0)
        : b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0),
    )
    .slice(0, 5);
  // Contas, cartões e objetivos ficam no topo, logo abaixo do saldo; depois vem o mês. "A vencer" olha os
  // próximos dias a partir de hoje, então só aparece no mês atual.
  return h`${finWallet()}${finGoalsStrip()}${finMonthBar(ym, isCurrent)}${finMonthOverview(ym)}${monthBudgetNotice(ym)}
    ${isCurrent ? finMonthUpcoming(upcomingDueItems()) : ''}
    ${isCurrent ? finComingBack() : ''}
    ${isCurrent ? finFixedSuggestions() : ''}
    <div class="fin-overview-grid">
      <section class="surface-open finance-recent"><div class="head"><div><h2>${recentTitle}</h2><p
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
// Gasto nos primeiros dias do mês (o mês pode começar no dia do salário).
function spentUntil(month, dayCount) {
  const { from, to } = finMonthRange(month);
  const last = addDays(from, dayCount - 1);
  const end = last < to ? last : to;
  return byCategory(
    S.finance.tx.filter((t) => t.date >= from && t.date <= end),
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

// Troca de mês da tela Mês: um título de seção como "Para onde foi", com setas discretas à direita.
function finMonthBar(ym, isCurrent) {
  const year = ym.slice(0, 4);
  const range = finStartDay() === 1 ? null : finMonthRange(ym);
  return h`<div class="fin-month-bar"><h2 aria-live="polite">${cap(monthName(ym))} <span>${year}</span>${
    range ? h`<small class="fin-month-range">de ${dayMonth(range.from)} a ${dayMonth(range.to)}</small>` : ''
  }</h2><div
    class="fin-month-steps">${
      isCurrent
        ? ''
        : h`<button type="button" class="screen-sec-link fin-month-today" data-action="fin-month" data-n="0"
      aria-label="Voltar para o mês atual">Hoje</button>`
    }<button type="button" class="fin-month-step" data-action="fin-month" data-n="-1" aria-label="Mês anterior">${icon(
      'chevLeft',
      20,
    )}</button><button type="button" class="fin-month-step" data-action="fin-month" data-n="1"
      aria-label="Próximo mês">${icon('chevRight', 20)}</button></div></div>`;
}

export function finMonthOverview(month = thisFinMonth()) {
  const now = today();
  const current = thisFinMonth();
  const isCurrent = month === current;
  const isPast = month < current;
  const name = monthName(month);
  const range = finMonthRange(month);
  const days = financeMonthDays(month, finStartDay(), now);
  const lastDay = days.total;
  const endLabel = dayMonth(range.to);
  const stats = monthStats(month);
  const room = dailyBudgetRoom(S.finance.budgets, S.finance.tx, month, now, finStartDay());
  // Mês atual: conta os dias que faltam. Mês futuro: o mês inteiro. Mês passado: não há "até o fim".
  const daysLeft = isCurrent ? days.left : isPast ? 0 : lastDay;
  // Com limites: livre = o que sobra nos limites. Sem limites: o que entrou menos o que saiu no mês.
  const free = room.hasLimits ? room.remainingCents : Math.max(0, stats.inAll - stats.outAll);
  const sunValue = room.hasLimits ? room.spentCents : stats.outAll;
  const sunTotal = room.hasLimits ? room.limitCents : stats.inAll;
  const perDay = daysLeft > 0 ? Math.floor(free / daysLeft) : 0;
  const over = room.hasLimits && room.overCents > 0;
  const freeLabel = isCurrent
    ? `livres até ${endLabel}`
    : isPast
      ? `sobraram em ${name}`
      : `livres previstos em ${name}`;
  // Passado: média do que saiu por dia. Futuro: quanto dá por dia com o que já está lançado.
  const dayTile = isCurrent
    ? ['Por dia, até o fim', perDay]
    : isPast
      ? ['Média por dia', Math.round(stats.outAll / lastDay)]
      : ['Por dia, no mês', perDay];
  const sunCard = h`<section class="card fin-sun-card" aria-label="${
    isCurrent ? 'O mês até agora' : `Resumo de ${ymLabel(month)}`
  }">${halfSun({
    value: sunValue,
    total: sunTotal || 1,
    size: 'lg',
    color: over ? 'var(--screen-bad)' : 'var(--area-finances)',
    big: over ? brl(room.overCents) : brl(free),
    small: over ? 'acima dos limites do mês' : freeLabel,
    label: over ? `Os limites do mês passaram ${brl(room.overCents)}.` : `${brl(free)} ${freeLabel}.`,
    className: 'fin-sun',
  })}<div class="fin-split"><div class="fin-tile is-spent"><span>${
    isCurrent || isPast ? 'Gasto no mês' : 'Previsto no mês'
  }</span><b>${money(stats.outAll)}</b></div><div
    class="fin-tile"><span>${dayTile[0]}</span><b>${money(dayTile[1])}</b></div></div>${
      room.hasLimits || isPast
        ? ''
        : h`<button type="button" class="fin-sun-hint" data-action="fin-go" data-t="planejamento" data-sub="limites">Definir
      limites por categoria</button>`
    }</section>`;

  // Frase do mês: no mês atual, comparado com o anterior até o mesmo dia; num mês passado, o mês inteiro.
  const previous = shiftMonth(month, -1);
  const untilDay = isCurrent ? dayDiff(now, range.from) + 1 : 31;
  const spentNow = spentUntil(month, untilDay);
  const spentBefore = spentUntil(previous, untilDay);
  const sameDay = isCurrent ? ' até este dia do mês' : '';
  let insight = '';
  if ((isCurrent || isPast) && spentBefore > 0 && spentNow > 0) {
    const diff = Math.round(((spentNow - spentBefore) / spentBefore) * 100);
    const less = diff < 0;
    insight = h`<p class="screen-insight" style="--tint-ink:${less ? 'var(--area-habits)' : 'var(--screen-cacau)'}">${icon(
      'trendUp',
      18,
    )}<span>${
      diff === 0
        ? h`Você gastou <b>o mesmo</b> que em ${monthName(previous)}${sameDay}.`
        : h`Você gastou <b>${Math.abs(diff)}% ${less ? 'menos' : 'mais'}</b> que em ${monthName(previous)}${sameDay}.`
    }</span></p>`;
  }

  // Para onde foi: categorias do mês com a barra do limite (ou da maior categoria, sem limite).
  const totals = expenseBudgetByCategory(S.finance.tx, month, now, finStartDay()).total;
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
    <div class="screen-sec"><h2 id="fin-where-title">${month > current ? 'Para onde vai' : 'Para onde foi'}</h2><button type="button" class="screen-sec-link"
      data-action="fin-go" data-t="relatorios" data-sub="categorias">Categorias</button></div>
    <section class="card fin-lines" aria-labelledby="fin-where-title">${
      categories.length
        ? h`<ul>${categories}</ul>`
        : h`<p class="fin-lines-empty">${
            isCurrent
              ? 'Nenhuma despesa neste mês ainda.'
              : isPast
                ? 'Nenhuma despesa neste mês.'
                : 'Nenhuma despesa prevista neste mês.'
          }</p>`
    }</section>`;
}

// "Vai voltar": despesas em que alguém ainda vai devolver uma parte. Some quando tudo voltou.
export function finComingBack() {
  const pending = S.finance.tx
    .filter((t) => t.type === 'out' && t.back && !t.back.done)
    .sort((a, b) => b.date.localeCompare(a.date));
  if (!pending.length) return '';
  const total = pending.reduce((sum, t) => sum + t.back.cents, 0);
  const shown = pending.slice(0, 4);
  return h`<div class="screen-sec"><h2 id="fin-back-title">Vai voltar</h2></div>
    <section class="card fin-lines" aria-labelledby="fin-back-title">
      <p class="fin-lines-total small muted">Faltam voltar ${money(total)}${
        pending.length > shown.length ? ` em ${pending.length} despesas` : ''
      }.</p>
      <ul>${shown.map(
        (t) => h`<li class="fin-line"><span>${dot(outMeta(t.category).c, outMeta(t.category).i)}</span><div
          class="fin-line-main"><span class="fin-line-title">${expenseTitle(t.desc || t.category)}</span><span
          class="fin-line-sub">${t.back.from ? h`<span class="user-value">${t.back.from}</span> · ` : ''}${dayMonth(t.date)}</span></div><span
          class="fin-line-value">${money(t.back.cents)}</span><button type="button" class="btn sm ghost"
          data-action="fin-back-done" data-id="${t.id}">Voltou</button></li>`,
      )}</ul>
    </section>`;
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
              class="fin-line-value">${money(item.cents)}</span>${
                item.recId
                  ? h`<button type="button" class="btn sm ghost fin-copy-code" data-action="fin-copy-code"
              data-id="${item.recId}" aria-label="Copiar código de ${expenseTitle(item.label)}">${icon('copy', 15)}</button>`
                  : ''
              }</li>`;
          })}</ul>`
        : h`<p class="fin-lines-empty">Nada para pagar nos próximos dias.</p>`
    }</section>`;
}

// Topo de Finanças: contas, cartões e objetivos numa faixa que rola para o lado, logo abaixo do saldo,
// para tudo isso ficar à vista sem descer a tela.

const bankName = (account) =>
  account.bank && account.bank !== OTHER_BANK && Object.hasOwn(BANKS, account.bank) ? BANKS[account.bank].name : '';

function dueText(date) {
  if (!date) return '';
  const days = dayDiff(date, today());
  if (days < 0) return 'Fatura vencida';
  if (days === 0) return 'Vence hoje';
  if (days === 1) return 'Vence amanhã';
  return `Vence ${Number(date.slice(8, 10))} ${MESES_L[Number(date.slice(5, 7)) - 1].slice(0, 3)}`;
}

function accountTile(account) {
  const balance = accBalance(account);
  const name = accountDisplayName(account);
  return h`<li><button type="button" class="fin-wallet-tile" data-action="acct-statement" data-id="${account.id}"
    aria-label="Extrato de ${name}">${accountChip(account)}<span class="fin-wallet-name">${name}</span><span
    class="fin-wallet-sub">${ACCOUNT_TYPES[account.type] || 'Conta'}</span><b
    class="fin-wallet-value${balance < 0 ? ' neg' : ''}">${money(balance)}</b></button></li>`;
}

function cardTile(card) {
  const info = cardInfo(card);
  const name = accountDisplayName(card);
  const bank = bankName(card);
  const alert = card.limitCents > 0 && info.percent >= 80;
  const late = info.due && dayDiff(info.due, today()) < 0 && info.currentDueCents > 0;
  const status = card.limitCents > 0 && info.overLimitCents > 0 ? 'Limite passou' : alert ? 'Limite quase no fim' : '';
  return h`<li><button type="button" class="fin-wallet-card${alert || late ? ' is-alert' : ''}" data-action="fin-go"
    data-t="cartoes" data-id="${card.id}" style="${bankCardStyle(card.bank)}" aria-label="Cartão ${name}: fatura ${
      info.currentDueCents ? 'em aberto' : 'zerada'
    }"><span class="fin-wallet-card-top"><span class="fin-wallet-card-bank">${bank || 'Cartão'}</span><i
    class="fin-wallet-card-chip" aria-hidden="true"></i></span><span
    class="fin-wallet-card-name">${name}</span><span class="fin-wallet-card-label">Fatura atual</span><b
    class="fin-wallet-value">${money(info.currentDueCents)}</b><span class="fin-wallet-card-foot">${
      status || dueText(info.due) || (card.limitCents ? h`Livre ${money(info.avail ?? 0)}` : '')
    }</span>${
      card.limitCents
        ? h`<span class="fin-wallet-card-bar" aria-hidden="true"><i style="--w:${Math.min(100, info.percent)}%"></i></span>`
        : ''
    }</button></li>`;
}

function finWallet() {
  const accounts = S.finance.accounts.filter((account) => !isCredit(account));
  const cards = S.finance.accounts.filter(isCredit);
  return h`<div class="screen-sec fin-wallet-head"><h2 id="fin-wallet-title">Contas e cartões</h2><button type="button"
    class="screen-sec-link" data-action="fin-go" data-t="contas">Ver tudo</button></div>
    <ul class="fin-wallet" aria-labelledby="fin-wallet-title">${accounts.map(accountTile)}${cards.map(cardTile)}<li><button
      type="button" class="fin-wallet-add" data-action="${cards.length ? 'acct-new' : 'acct-new-card'}">${icon(
        'plus',
        18,
      )}<span>${cards.length ? 'Nova conta' : 'Novo cartão'}</span></button></li></ul>`;
}

function finGoalsStrip() {
  const F = S.finance;
  const goals = (F.goals || [])
    .map((goal) => ({ goal, saved: linkedGoalProgressCents(goal, F.accounts, F.tx) }))
    .filter(({ goal }) => goal.targetCents > 0)
    .sort(
      (a, b) =>
        Number(a.saved >= a.goal.targetCents) - Number(b.saved >= b.goal.targetCents) ||
        (a.goal.deadline || '9999').localeCompare(b.goal.deadline || '9999'),
    );
  const head = h`<div class="screen-sec fin-wallet-head"><h2 id="fin-goals-title">Objetivos</h2>${
    goals.length
      ? h`<button type="button" class="screen-sec-link" data-action="fin-go" data-t="planejamento"
      data-sub="objetivos">Ver todos</button>`
      : ''
  }</div>`;
  if (!goals.length) {
    return h`${head}<button type="button" class="fin-goal-empty" data-action="goal-new">${icon('target', 18)}<span>Crie
      um objetivo e veja aqui quanto já guardou</span>${icon('plus', 18)}</button>`;
  }
  return h`${head}<ul class="fin-wallet fin-goals" aria-labelledby="fin-goals-title">${goals.map(({ goal, saved }) => {
    const percent = Math.min(100, Math.round((saved / goal.targetCents) * 100));
    return h`<li><button type="button" class="fin-goal-tile" data-action="fin-go" data-t="planejamento"
      data-sub="objetivos" aria-label="${goal.name}: ${percent}% guardado"><span class="fin-wallet-name">${goal.name}</span><b
      class="fin-goal-percent">${percent}%</b><span class="fin-wallet-card-bar" aria-hidden="true"><i
      style="--w:${percent}%"></i></span><span class="fin-wallet-sub">${money(saved)} de ${money(
        goal.targetCents,
      )}</span></button></li>`;
  })}</ul>`;
}
