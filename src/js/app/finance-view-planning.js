import { h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { shortDate, today } from '../utils/dates.js';
import { expenseBudgetByCategory, linkedGoalProgressCents } from '../features/finance/calculations.js';
import { budgetSettingsFor } from '../features/finance/budget-insights.js';
import { norm } from './core.js';
import { recList } from './finance-extras.js';
import { areaEmpty, expenseTitle, money } from './shell.js';
import { catNames, financePanelViews, S, ui } from './state.js';
import { outMeta, accountDisplayName } from './finance-view-base.js';
import {
  catChip,
  financeInstallmentPlans,
  finInstallments,
  monthNav,
  FIN_PLAN_TABS,
  finPlanPicker,
} from './finance-view-parts.js';
import { goalPlanLine, finFixas, budBar } from './finance-view-summary.js';

// Finanças: aba Planejamento (limites e objetivos)
function budgetRowHtml(r) {
  const m = outMeta(r.n),
    over = r.lim > 0 && r.sp > r.lim;
  const alertPct = budgetSettingsFor(S.settings.prefs.financeBudgetSettings, r.n).alertPct;
  const nearLimit = r.lim > 0 && !over && (r.sp / r.lim) * 100 >= alertPct;
  const label = `Definir limite de ${r.n}${nearLimit ? `. Atenção: atingiu pelo menos ${alertPct}% do limite mensal.` : ''}`;
  return h`<li data-cat-name="${r.n}"><button class="fr-main" data-action="budget-edit" data-c="${r.n}"
    aria-label="${label}">${catChip(m)}<span class="grow"><span
    class="ttl expense-name">${expenseTitle(r.n)}</span>${
      r.lim
        ? h`<span
    class="meta2">Até hoje: ${money(r.realized)} · data futura: ${money(r.upcoming)} · total ${money(r.sp)} de ${money(r.lim)}${
      over
        ? h` · <span
    class="m-bad">acima em ${money(r.sp - r.lim)}</span>`
        : h` · restam ${money(r.lim - r.sp)}`
    }</span>${
      nearLimit
        ? h`<small
    class="budget-threshold-alert">Atenção: atingiu pelo menos ${alertPct}% do limite mensal.</small>`
        : ''
    }${budBar(r.sp, r.lim)}`
        : h`<span
    class="meta2">${r.sp ? h`Até hoje: ${money(r.realized)} · data futura: ${money(r.upcoming)} · total ${money(r.sp)} · ` : ''}sem limite</span>`
    }</span>${icon('chevRight', 16)}</button></li>`;
}
function finPlanLimites(ym) {
  const F = S.finance,
    asOfDate = today();
  const budgetTotals = expenseBudgetByCategory(F.tx, ym, asOfDate);
  const spent = Object.fromEntries(budgetTotals.total);
  const throughToday = Object.fromEntries(budgetTotals.throughToday);
  const afterToday = Object.fromEntries(budgetTotals.afterToday);
  const names = [...new Set([...catNames('out'), ...Object.keys(spent), ...Object.keys(F.budgets)])].filter(
    (n) => n !== 'Estudos' || spent[n] || F.budgets[n],
  );
  const rows = names
    .map((n) => ({
      n,
      sp: spent[n] || 0,
      realized: throughToday[n] || 0,
      upcoming: afterToday[n] || 0,
      lim: (F.budgets[n] || {}).cents || 0,
    }))
    .sort((a, b) => (b.lim > 0) - (a.lim > 0) || b.sp - a.sp);
  const activeRows = rows.filter((r) => r.lim > 0 || r.sp > 0);
  const otherRows = rows.filter((r) => r.lim === 0 && r.sp === 0);
  const primaryRows = activeRows.length ? activeRows : rows.filter((r) => !r.n.includes(' > '));
  const secondaryRows = activeRows.length ? otherRows : rows.filter((r) => r.n.includes(' > '));
  const limited = rows.filter((r) => r.lim > 0),
    tl = limited.reduce((s, r) => s + r.lim, 0),
    ts = limited.reduce((s, r) => s + r.sp, 0);
  const totalRealized = limited.reduce((s, r) => s + r.realized, 0);
  const totalUpcoming = limited.reduce((s, r) => s + r.upcoming, 0);
  const currentMonth = ym === asOfDate.slice(0, 7);
  const [budgetYear, budgetMonth] = ym.split('-').map(Number);
  const budgetDays = new Date(budgetYear, budgetMonth, 0).getDate();
  const daysLeft = currentMonth ? budgetDays - Number(asOfDate.slice(8)) + 1 : 0;
  const dailyRoom = daysLeft && tl > ts ? Math.floor((tl - ts) / daysLeft) : 0;
  const queryNeedle = norm((ui.finBudgetQ || '').trim());
  return h`<section class="card"><div class="head"><h2>Limites do mês</h2><button class="btn ghost sm"
      data-action="category-manager">Gerenciar categorias</button></div>
      ${
        limited.length
          ? h`<div><div class="row budget-total-row"><b>${money(ts)}</b><span
        class="small muted">de ${money(tl)}</span></div>${budBar(ts, tl)}<p
        class="small budget-summary-note ${ts > tl ? 'err' : 'muted'}">${ts > tl ? h`Passou ${money(ts - tl)} do limite total.` : h`Restam ${money(tl - ts)} nas categorias com limite.`}</p><p
        class="small muted">Do total, ${money(totalRealized)} têm data até hoje e ${money(totalUpcoming)} têm data futura. O limite soma ambos; a situação de pagamento é independente da data.</p>${
          currentMonth
            ? h`<p
        class="small budget-daily-room">${dailyRoom ? h`Você ainda pode gastar cerca de ${money(dailyRoom)} por dia nos próximos ${daysLeft} dias.` : ts >= tl ? 'Os limites mensais já foram atingidos.' : `Sem valor restante nos limites para os próximos ${daysLeft} dias.`}</p>`
            : ''
        }</div>`
          : h`<p
        class="small muted">Defina um limite mensal para as categorias em que quer controlar os gastos. Toque em uma categoria abaixo.</p>`
      }
      <ul class="list budget-list">${primaryRows.map(budgetRowHtml)}</ul>
      ${
        secondaryRows.length
          ? h`<details class="finance-other-categories" id="d-budget-other" ${ui.openDetails['budget-other'] ? raw('open') : ''}>
            <summary><span>Outras categorias sem limite (${secondaryRows.length})</span>${icon('chevDown', 16)}</summary>
            <label class="search finance-budget-search"><span class="sr">Buscar categoria</span>${icon('search', 16)}<input
              id="budget-cat-search" type="search" data-keep value="${ui.finBudgetQ || ''}"
              placeholder="Buscar categoria para definir limite…" data-input="budget-cat-search"></label>
            <ul class="list budget-other-list" id="budget-other-list">${secondaryRows.map((r) => {
              const hidden = queryNeedle && !norm(r.n).includes(queryNeedle);
              return hidden ? raw(budgetRowHtml(r).s.replace('<li ', '<li hidden ')) : budgetRowHtml(r);
            })}</ul>
          </details>`
          : ''
      }</section>`;
}
function finPlanObjetivos() {
  const F = S.finance;
  return h`<section class="card"><div class="head"><h2>Objetivos</h2>${
    F.goals.length
      ? h`<button class="btn sm"
    data-action="goal-new">${icon('plus', 16)}Novo objetivo</button>`
      : ''
  }</div>
    ${
      F.goals.length
        ? h`<ul class="goal-list">${F.goals.map((g) => {
            const savedCents = linkedGoalProgressCents(g, F.accounts, F.tx);
            const linkedAccount = F.accounts.find((account) => account.id === g.linkedAccountId);
            const pc = g.targetCents ? Math.min(100, Math.round((savedCents / g.targetCents) * 100)) : 0;
            const complete = savedCents >= g.targetCents;
            return h`<li class="goal-item${complete ? ' is-complete' : ''}"><div class="goal-heading"><span
              class="ttl">${g.name}${g.sample ? h` <span class="badge">Exemplo</span>` : ''}${
                complete
                  ? h` <span
              class="badge ok">Concluído</span>`
                  : ''
              }</span><b class="goal-percent">${pc}%</b></div><div
              class="bar goal-progress" role="progressbar" aria-valuenow="${pc}" aria-valuemin="0" aria-valuemax="100"
              aria-label="Progresso de ${g.name}"><span style="width:${pc}%"></span></div><span
              class="small muted">${money(savedCents)} de ${money(g.targetCents)} · ${linkedAccount ? `saldo acompanhado: ${accountDisplayName(linkedAccount)}` : g.linkedAccountId ? 'conta vinculada indisponível' : 'acompanhamento manual'} · ${g.deadline ? 'até ' + shortDate(g.deadline) : 'Sem prazo'}</span>${goalPlanLine(g, savedCents)}<div
              class="goal-actions"><button class="btn sm" data-action="goal-edit" data-id="${g.id}"
              aria-label="Editar objetivo ${g.name}">Editar</button>${
                linkedAccount
                  ? h`<span
              class="small muted">Saldo sincronizado com a conta</span>`
                  : h`<button class="btn sm"
              data-action="goal-dep" data-id="${g.id}">Guardar</button>`
              }<button class="ibtn" data-action="goal-del"
              data-id="${g.id}" aria-label="Excluir objetivo ${g.name}">${icon('trash', 18)}</button></div></li>`;
          })}</ul>`
        : areaEmpty(
            'Nenhum objetivo ainda.',
            'Defina um objetivo e acompanhe o quanto já separou para ele.',
            h`<button type="button" class="btn primary"
              data-action="goal-new">${icon('plus', 16)}Criar primeiro objetivo</button>`,
            'target',
            'h3',
          )
    }</section>`;
}
export function finPlanejamento() {
  const F = S.finance,
    ym = ui.finMonth;
  const active = FIN_PLAN_TABS.some(([id]) => id === ui.finPlanTab) ? ui.finPlanTab : 'limites';
  const limitCount = Object.values(F.budgets || {}).filter((b) => (b?.cents || 0) > 0).length;
  const goalCount = (F.goals || []).length;
  const commitmentCount = financeInstallmentPlans().length + recList().filter((r) => !r.paused).length;
  const content =
    active === 'objetivos'
      ? finPlanObjetivos()
      : active === 'relatorios'
        ? financePanelViews.relatorios()
        : active === 'compromissos'
          ? h`${finInstallments()}${finFixas()}`
          : finPlanLimites(ym);
  return h`${active === 'limites' ? monthNav() : ''}${finPlanPicker({
    limites: limitCount,
    objetivos: goalCount,
    compromissos: commitmentCount,
  })}<div id="fin-plan-panel" role="tabpanel" aria-labelledby="fin-plan-tab-${active}">${content}</div>`;
}
