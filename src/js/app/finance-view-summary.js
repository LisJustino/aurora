import { dayArc } from '../utils/day-arc.js';
import { h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { addDays, dayDiff, MESES_L, today, ymLabel } from '../utils/dates.js';
import { dailyBudgetRoom, expenseBudgetByCategory, goalMonthlyPlan } from '../features/finance/calculations.js';
import { bulkApplyLabel, bulkPreviewSummary, bulkPreviewText } from '../features/finance/bulk-entry.js';
import { cycleStats, nextPeriodRange } from '../features/cycle/calculations.js';
import { hasCurrentCycleDataConsent } from '../services/cycle-consent.js';
import { agendaForMonth as buildAgendaForMonth } from '../features/planning/agenda.js';
import { plural } from './core.js';
import { recList } from './finance-extras.js';
import { areaEmpty, areaOn, brl, expenseTitle, money } from './shell.js';
import { accountSession, financePanelViews, S, ui } from './state.js';
import { finMonthRange, finStartDay, thisFinMonth } from './finance-period.js';
import { financeMonthDays } from '../features/finance/period.js';
import {
  catMeta,
  byCategory,
  netBalance,
  shiftMonth,
  isPaid,
  isCredit,
  accById,
  accountDisplayName,
  accName,
  monthStats,
  cardStatements,
} from './finance-view-base.js';
import { catChip } from './finance-view-parts.js';
import { finRitmo, monthlyFlowChart } from './finance-view-charts.js';
import { monthBudgetNotice } from './finance-month-plans.js';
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
    invoices = F.accounts.filter(isCredit).flatMap((card) =>
      cardStatements(card)
        .payable.filter((statement) => statement.dueDate?.startsWith(`${ym}-`))
        .map((statement) => ({
          date: statement.dueDate,
          label: `Fatura ${accountDisplayName(card)}`,
          amount: amount(statement.cents),
        })),
    );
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
export function upcomingDueItems(until = addDays(today(), UPCOMING_WINDOW_DAYS)) {
  const F = S.finance,
    limit = until;
  const bills = F.tx
    .filter((t) => t.type === 'out' && !isPaid(t) && t.date <= limit && !isCredit(accById(t.accountId)))
    .map((t) => {
      const rec = t.recId ? recList().find((r) => r.id === t.recId) : null;
      return {
        key: `tx-${t.id}`,
        id: t.id,
        date: t.date,
        label: t.desc || t.category || 'Despesa',
        category: t.category,
        accountId: t.accountId,
        cents: t.cents,
        kind: 'bill',
        ...(rec?.payCode ? { recId: rec.id } : {}),
      };
    });
  const invoices = F.accounts.filter(isCredit).flatMap((card) =>
    cardStatements(card)
      .payable.filter((statement) => statement.dueDate && statement.dueDate <= limit)
      .map((statement) => ({
        key: `card-${card.id}-${statement.month}`,
        cardId: card.id,
        date: statement.dueDate,
        label: `Fatura ${accountDisplayName(card)}`,
        cents: statement.cents,
        kind: 'invoice',
      })),
  );
  return [...bills, ...invoices].sort((a, b) => a.date.localeCompare(b.date) || b.cents - a.cents);
}

export function finResumo() {
  const current = thisFinMonth(),
    ym = ui.finMonth || current,
    isCurrent = ym === current;
  const sub = ui.finTab === 'metas' ? 'metas' : ui.finResumoTab || 'geral';
  // Direção A: uma fileira de abas só (Resumo, Extrato, Contas, Metas). "Próximos dias" abre a partir
  // do Resumo, com um voltar, em vez de uma segunda fileira de abas.
  if (sub === 'metas') return h`${financePanelViews?.planejamento ? financePanelViews.planejamento() : ''}`;
  if (sub === 'proximos')
    return h`<button type="button" class="fin-back" data-action="fin-resumo-tab" data-v="geral">${icon('chevLeft', 16)}Resumo</button>${
      isCurrent ? finDueHero() : ''
    }${isCurrent ? finForecast(ym) : ''}${
      isCurrent
        ? finMonthUpcoming(upcomingDueItems(monthEndDate(ym)))
        : h`<p class="small muted">Os próximos vencimentos aparecem no mês atual.</p>`
    }`;
  return finResumoGeral(ym, isCurrent);
}

function finResumoGeral(ym, isCurrent) {
  const hidden = ui.financeValuesHidden;
  const sun = finSunData(ym);
  // Parte já usada do mês (gasto sobre o limite ou sobre o que entrou).
  const spentShare = sun.over ? 1 : sun.sunTotal > 0 ? Math.max(0, Math.min(1, sun.sunValue / sun.sunTotal)) : 0;
  const eye = h`<button type="button" class="fin-eye" data-action="finance-values-toggle"
    aria-pressed="${String(hidden)}" aria-label="${hidden ? 'Mostrar valores' : 'Ocultar valores'}">${icon(
      hidden ? 'eyeOff' : 'eye',
      19,
    )}</button>`;
  // O número grande é o saldo de hoje nas contas (sem cartões); o livre do mês vem logo abaixo.
  const hasAccounts = S.finance.accounts.some((account) => !isCredit(account));
  const balance = netBalance();
  const monthCap = sun.over
    ? sun.room.hasLimits
      ? 'Acima dos limites do mês'
      : 'Faltam para fechar o mês'
    : sun.freeLabel.replace(/^./u, (letter) => letter.toUpperCase());
  const monthValue = money(sun.over ? sun.overCents : sun.free);
  return h`${monthBudgetNotice(ym)}
    <div class="fin-grid-2">
      <div class="fin-col-main">
        <section class="card fin-sun-card sun-meter is-money" aria-label="Resumo de ${monthName(ym)}">
          <div class="hero-figure">
            <div class="hero-top"><span class="hero-cap">${hasAccounts ? 'Disponível no saldo' : monthCap}</span>${eye}</div>
            <div class="hero-num num${!hasAccounts && sun.over ? ' is-late' : ''}">${hasAccounts ? money(balance) : monthValue}</div>${
              hasAccounts
                ? h`<p class="small muted">${monthCap}: <b class="num${sun.over ? ' is-late' : ''}">${monthValue}</b></p>`
                : ''
            }
          </div>
          ${finMonthArc(spentShare, sun.over)}
          <div class="fin-stats">
            <div class="fin-stat"><span class="k">${sun.isCurrent || sun.isPast ? 'Entradas no mês' : 'Entradas previstas'}</span><span
              class="v num">${money(sun.stats.inAll)}</span></div>
            <button type="button" class="fin-stat fin-stat-btn" data-action="fin-go" data-t="gastos"
              aria-label="Ver gastos do mês"><span class="k">${sun.isCurrent || sun.isPast ? 'Gasto no mês' : 'Previsto no mês'}</span><span
              class="v num">${money(sun.stats.outAll)}</span></button>
            <div class="fin-stat"><span class="k">${sun.dayTile[0]}</span><span class="v num">${money(sun.dayTile[1])}</span></div>
          </div>
        </section>
        ${finBulkInline()}
        ${isCurrent ? finMonthUpcoming(upcomingDueItems(monthEndDate(ym))) : ''}
      </div>
      <div class="fin-col-side">
        ${finCategoriesCard(ym)}
      </div>
    </div>
    `;
}

// Último dia do mês (calendário) de um `ym`: o previsto e os vencimentos vão até o dia 31.
function monthEndDate(ym) {
  const [year, month] = ym.split('-').map(Number);
  return `${ym}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;
}

const weekdayLong = (key) => {
  const [year, month, day] = String(key).split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '');
};

// "Vence hoje" / "Amanhã, 16 de dezembro" / "Em 2 dias, 16 de dezembro" / "Atrasada desde 10 de dezembro".
function dueWhenLabel(date) {
  const days = dayDiff(date, today());
  if (days < 0) return `Atrasada desde ${dayMonth(date)}`;
  if (days === 0) return 'Vence hoje';
  if (days === 1) return `Amanhã, ${dayMonth(date)}`;
  return `Em ${days} dias, ${dayMonth(date)}`;
}

// Próximo vencimento dentro do herói do saldo: pagar marca o lançamento
// como pago (ou abre o diálogo de pagar fatura) e o herói passa a mostrar o próximo;
// "Lembrar amanhã" esconde o herói até amanhã.
function finDueHero() {
  if (S.settings.prefs.financeDueDismissedDay === today()) return '';
  const next = upcomingDueItems()[0];
  if (!next) return '';
  const late = dayDiff(next.date, today()) < 0;
  const account =
    next.kind === 'invoice'
      ? h`no cartão <span class="user-value">${accountDisplayName(accById(next.cardId))}</span>`
      : h`na <span class="user-value">${accName(next.accountId)}</span>`;
  const pay =
    next.kind === 'invoice'
      ? h`<button type="button" class="btn primary" data-action="pay-inv" data-id="${next.cardId}">Pagar agora</button>`
      : h`<button type="button" class="btn primary" data-action="tx-paid" data-id="${next.id}">Pagar agora</button>`;
  return h`<div class="fin-due-hero" aria-labelledby="fin-due-hero-title">
    <p class="fin-due-hero-kicker">${late ? 'Vencimento atrasado' : 'Próximo vencimento'} · ${weekdayLong(next.date)}, ${Number(next.date.slice(8, 10))}</p>
    <h2 id="fin-due-hero-title">${next.kind === 'invoice' ? next.label : expenseTitle(next.label)} · ${money(next.cents)}</h2>
    <p class="small muted">${dueWhenLabel(next.date)}, ${account}.</p>
    <div class="row fin-due-hero-actions">${pay}<button type="button" class="btn ghost"
      data-action="fin-due-remind">Lembrar amanhã</button></div>
  </div>`;
}

// Saldo previsto: saldo de hoje menos os vencimentos até o fim do mês, com quanto dá por dia.
function finForecast(ym) {
  const now = today();
  const endDate = monthEndDate(ym);
  const lastDay = Number(endDate.slice(8, 10));
  const balance = netBalance();
  const due = upcomingDueItems(endDate);
  const dueTotal = due.reduce((sum, item) => sum + item.cents, 0);
  const previsto = balance - dueTotal;
  const daysLeft = Math.max(1, dayDiff(endDate, now));
  const perDay = Math.round(previsto / daysLeft);
  const names = due.map((item) => (item.kind === 'invoice' ? item.label : expenseTitle(item.label)).toLowerCase());
  const namesText = names.length > 4 ? `${names.slice(0, 4).join(', ')} e mais ${names.length - 4}` : names.join(', ');
  return h`<section class="card fin-forecast" aria-labelledby="fin-forecast-title">
    <div class="head"><div><h2 id="fin-forecast-title">Saldo previsto</h2></div><span
      class="fin-forecast-end">fim de ${monthName(ym)}</span></div>
    <dl class="fin-forecast-rows">
      <div><dt>Saldo de hoje</dt><dd>${money(balance)}</dd></div>
      <div><dt>Vencimentos até dia ${lastDay}</dt><dd>${dueTotal ? money(-dueTotal) : money(0)}</dd></div>
    </dl>
    <p class="fin-forecast-total"><span>Previsto para fechar ${monthName(ym)}</span><b>${money(previsto)}</b></p>
    <p class="fin-forecast-note">${
      due.length ? h`É o saldo de hoje menos ${namesText}. ` : 'Nada mais para vencer até o fim do mês. '
    }Se nada mais sair, sobram cerca de ${money(perDay)} por dia até o dia ${lastDay}.</p>
  </section>`;
}

// O mês seguinte: o que já está lançado em janeiro + as fixas projetadas (sem "≈": o app não marca
// valores estimados; usa o valor da fixa). Exclui a fixa que já tem lançamento gerado em janeiro.
function nextMonthDueItems() {
  const current = thisFinMonth();
  const next = shiftMonth(current, 1);
  const [year, month] = next.split('-').map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  const endNext = `${next}-${String(lastDay).padStart(2, '0')}`;
  const scheduled = upcomingDueItems(endNext).filter((item) => item.date > monthEndDate(current));
  const generated = new Set(S.finance.tx.filter((t) => t.recId && t.date.startsWith(`${next}-`)).map((t) => t.recId));
  const projected = recList()
    .filter((r) => !r.paused && r.type === 'out' && !generated.has(r.id))
    .map((r) => ({
      key: `rec-${r.id}`,
      date: `${next}-${String(Math.min(r.day, lastDay)).padStart(2, '0')}`,
      label: r.desc || r.category || 'Despesa',
      category: r.category,
      cents: r.cents,
      kind: 'bill',
    }));
  return [...scheduled, ...projected].sort((a, b) => a.date.localeCompare(b.date) || b.cents - a.cents);
}

// "Vários de uma vez" inline no Resumo: o mesmo cadastro em lote do diálogo tx-bulk, com prévia ao vivo.
function finBulkInline() {
  if (!S.finance.accounts.length) return '';
  if (!ui.finBulkOpen) {
    return h`<div class="fin-bulk-toggle-row"><button type="button" class="btn ghost sm" data-action="fin-bulk-toggle"
      aria-expanded="false">${icon('list', 15)}Vários de uma vez</button></div>`;
  }
  const summary = bulkPreviewSummary(ui.finBulkText || '', today());
  return h`<section class="card fin-bulk-panel" aria-labelledby="fin-bulk-title">
    <div class="head"><div><h2 id="fin-bulk-title">Vários de uma vez · um por linha</h2><p class="small muted">Nome e
      valor em cada linha. Comece com + se for entrada — o resto entra como gasto, na conta corrente.</p></div><button
      type="button" class="btn ghost sm" data-action="fin-bulk-toggle" aria-expanded="true">Fechar</button></div>
    <label class="f-label" for="fin-bulk-text">Lançamentos</label>
    <textarea id="fin-bulk-text" data-input="fin-bulk-text" rows="5" spellcheck="false" autocomplete="off"
      autocapitalize="sentences" placeholder="Padaria 28,50&#10;Transporte 18,00&#10;Café com a Ana 16,00">${ui.finBulkText || ''}</textarea>
    <p id="fin-bulk-preview" class="fin-bulk-preview" aria-live="polite">${bulkPreviewText(summary)}</p>
    <div class="row"><button type="button" id="fin-bulk-apply" class="btn primary" data-action="fin-bulk-apply"
      ${summary.valid ? '' : raw('disabled')}>${bulkApplyLabel(summary)}</button><button type="button" class="btn ghost"
      data-action="fin-bulk-toggle">Fechar</button></div>
  </section>`;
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

const monthName = (ym) => MESES_L[Number(ym.slice(5, 7)) - 1] || '';
const dayMonth = (key) => `${Number(key.slice(8, 10))} de ${monthName(key)}`;

// O que o sol de Finanças mostra num mês: o quanto está livre, o gasto e quanto dá por dia.
// O herói do Resumo e o cartão do mês (finMonthOverview) usam o mesmo cálculo.
function finSunData(month = thisFinMonth()) {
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
  // Sem limites, o mês fica no vermelho quando o previsto de saída passa do que entra.
  const shortCents = room.hasLimits ? 0 : Math.max(0, stats.outAll - stats.inAll);
  const over = room.hasLimits ? room.overCents > 0 : shortCents > 0;
  const overCents = room.hasLimits ? room.overCents : shortCents;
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
  return {
    isCurrent,
    isPast,
    range,
    stats,
    room,
    free,
    sunValue,
    sunTotal,
    perDay,
    over,
    overCents,
    freeLabel,
    dayTile,
  };
}
// O meio sol do mês: o arco anda conforme o dinheiro livre do mês vai sendo usado.
function finMonthArc(share, over) {
  const percent = Math.round(share * 100);
  return h`<div class="fin-month-arc${over ? ' is-over' : ''}">${dayArc({
    done: percent,
    total: 100,
    count: false,
    label: over ? 'Limites do mês ultrapassados' : `${percent}% do mês já usado`,
  })}<span class="fin-month-arc-cap" aria-hidden="true">${over ? 'acima' : `${percent}% usado`}</span></div>`;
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

// Frase do mês: no mês atual, comparado com o anterior até o mesmo dia; num mês passado, o mês inteiro.
function finMonthInsight(month = thisFinMonth()) {
  const now = today();
  const current = thisFinMonth();
  const isCurrent = month === current;
  const isPast = month < current;
  if (!isCurrent && !isPast) return '';
  const { range } = finSunData(month);
  const previous = shiftMonth(month, -1);
  const untilDay = isCurrent ? dayDiff(now, range.from) + 1 : 31;
  const spentNow = spentUntil(month, untilDay);
  const spentBefore = spentUntil(previous, untilDay);
  if (!(spentBefore > 0 && spentNow > 0)) return '';
  const diff = Math.round(((spentNow - spentBefore) / spentBefore) * 100);
  const less = diff < 0;
  const sameDay = isCurrent ? ' até este dia do mês' : '';
  return h`<aside class="insight fin-insight" style="--tint:var(--fin-soft);--tint-ink:${less ? 'var(--hab-ink)' : 'var(--fin-ink)'}"><span aria-hidden="true">${icon(
    'sparkles',
    16,
  )}</span><span>${
    diff === 0
      ? h`Você gastou <b>o mesmo</b> que em ${monthName(previous)}${sameDay}.`
      : h`Você gastou <b>${Math.abs(diff)}% ${less ? 'menos' : 'mais'}</b> que em ${monthName(previous)}${sameDay}.`
  }</span></aside>`;
}

// Para onde foi: categorias do mês com a barra do limite (ou da maior categoria, sem limite).
function finCategoriesCard(month = thisFinMonth()) {
  const now = today();
  const current = thisFinMonth();
  const isCurrent = month === current;
  const isPast = month < current;
  const totals = expenseBudgetByCategory(S.finance.tx, month, now, finStartDay()).total;
  const top = totals[0]?.[1] || 1;
  const categories = totals.slice(0, 5).map(([name, cents]) => {
    const limit = S.finance.budgets?.[name]?.cents || 0;
    const width = Math.min(100, Math.round((cents / (limit || top)) * 100));
    const overLimit = limit > 0 && cents > limit;
    return h`<li class="cat-bar-row"><div class="cat-bar-top"><span>${expenseTitle(name)}</span><span class="num cat-val" style="${
      overLimit ? 'color:var(--bad)' : ''
    }">${money(cents)}</span></div><div class="bar-track"><i
      class="bar-fill" style="width:${width}%${overLimit ? ';background:var(--bad)' : ''}"></i></div></li>`;
  });
  return h`<section class="card fin-lines fin-cat-card" aria-labelledby="fin-where-title"><div class="screen-sec"><h2 id="fin-where-title">${month > current ? 'Para onde vai' : 'Para onde foi'}</h2><button type="button" class="screen-sec-link"
      data-action="fin-go" data-t="gastos">Definir orçamento</button></div>${
        categories.length
          ? h`<ul class="fin-cat-bars">${categories}</ul>`
          : h`<p class="fin-lines-empty">${
              isCurrent
                ? 'Nenhuma despesa neste mês ainda.'
                : isPast
                  ? 'Nenhuma despesa neste mês.'
                  : 'Nenhuma despesa prevista neste mês.'
            }</p>`
      }</section>`;
}

export function finMonthOverview(month = thisFinMonth()) {
  const current = thisFinMonth();
  const isCurrent = month === current;
  const isPast = month < current;
  const { stats, room, free, sunValue, sunTotal, over, overCents, freeLabel, dayTile } = finSunData(month);
  // O sol do mês atual já mora no herói do Resumo; aqui ele só aparece quando se olha outro mês.
  const sunCard = isCurrent
    ? ''
    : h`<section class="card fin-sun-card sun-meter is-money" aria-label="Resumo de ${ymLabel(month)}"><div class="hero-figure">
        <div class="hero-num num${over ? ' is-late' : ''}">${over ? brl(overCents) : brl(free)}</div>
        <div class="hero-cap">${over ? (room.hasLimits ? 'acima dos limites do mês' : 'faltam para fechar o mês') : freeLabel}</div>
      </div>${finMonthArc(over ? 1 : sunTotal > 0 ? Math.min(1, sunValue / sunTotal) : 0, over)}<div class="fin-split"><div class="fin-tile is-spent"><span>${
        isCurrent || isPast ? 'Gasto no mês' : 'Previsto no mês'
      }</span><b>${money(stats.outAll)}</b></div><div
      class="fin-tile"><span>${dayTile[0]}</span><b>${money(dayTile[1])}</b></div></div>${
        room.hasLimits || isPast
          ? ''
          : h`<button type="button" class="fin-sun-hint" data-action="fin-go" data-t="gastos">Definir
      limites por categoria</button>`
      }</section>`;

  return h`${sunCard}${finMonthInsight(month)}${finCategoriesCard(month)}`;
}

function finMonthUpcoming(items) {
  const now = today();
  const lastDay = Number(monthEndDate(thisFinMonth()).slice(8, 10));
  const total = items.reduce((sum, item) => sum + item.cents, 0);
  const shown = items.slice(0, 5);
  const january = nextMonthDueItems();
  const januaryShown = ui.finNextMonthAll ? january : january.slice(0, 5);
  const dueRow = (item, sub, withCopy) => {
    const late = dayDiff(item.date, now) < 0;
    const sealMonth = MESES_L[Number(item.date.slice(5, 7)) - 1].slice(0, 3).toUpperCase();
    return h`<li class="fin-line"><span class="fin-date-seal" aria-hidden="true"><b>${Number(
      item.date.slice(8, 10),
    )}</b><small>${sealMonth}</small></span><div class="fin-line-main"><span
      class="fin-line-title">${item.kind === 'invoice' ? item.label : expenseTitle(item.label)}</span><span
      class="fin-line-sub${late ? ' is-over' : ''}">${sub}</span></div><span
      class="fin-line-value">${money(item.cents)}</span>${
        withCopy && item.recId
          ? h`<button type="button" class="btn sm ghost fin-copy-code" data-action="fin-copy-code"
      data-id="${item.recId}" aria-label="Copiar código de ${expenseTitle(item.label)}">${icon('copy', 15)}</button>`
          : ''
      }</li>`;
  };
  return h`<div class="screen-sec"><h2 id="fin-upcoming-title">Próximos dias</h2><span
    class="small muted">até dia ${lastDay} · ${money(total)}</span></div>
    <section class="card fin-lines" aria-labelledby="fin-upcoming-title">${
      shown.length
        ? h`<ul>${shown.map((item) => dueRow(item, dueWhenLabel(item.date), true))}</ul>${
            items.length > shown.length
              ? h`<p class="fin-lines-more"><button type="button" class="screen-sec-link" data-action="fin-go"
            data-t="extrato" data-f="pendentes" data-clear-fin-filters>Ver todas</button></p>`
              : ''
          }`
        : h`<p class="fin-lines-empty">Nada para pagar até o fim do mês.</p>`
    }${
      january.length
        ? h`<div class="fin-january"><h3>E em ${monthName(shiftMonth(thisFinMonth(), 1))} já tem</h3><p
        class="small muted">para se planejar</p><ul>${januaryShown.map((item) =>
          dueRow(item, `${Number(item.date.slice(8, 10))} de ${monthName(item.date.slice(0, 7))}`, false),
        )}</ul>${
          january.length > 5
            ? h`<p class="fin-lines-more"><button type="button" class="screen-sec-link" data-action="fin-next-month-all"
          aria-expanded="${Boolean(ui.finNextMonthAll)}">${ui.finNextMonthAll ? 'Ver menos' : `Ver todos (${january.length})`}</button></p>`
            : ''
        }</div>`
        : ''
    }</section>`;
}

// Topo de Finanças: contas e cartões numa lista só, logo abaixo do saldo, para tudo ficar à vista
// sem descer a tela e sem nada cortado na borda.
