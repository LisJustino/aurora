// Finanças: telas do orçamento total do mês e dos gastos que parecem fixos (as ações ficam em finance-month-actions.js).
import { h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { today } from '../utils/dates.js';
import { expenseBudgetByCategory } from '../features/finance/calculations.js';
import { fixedCandidates, totalBudgetStatus } from '../features/finance/month-plans.js';
import { brl } from '../utils/currency.js';
import { S, ui } from './state.js';
import { finStartDay, thisFinMonth } from './finance-period.js';

// Sem importar shell.js nem finance-extras.js (fecharia ciclo de módulos); igual ao money() de shell.js.
const money = (cents) =>
  ui.financeValuesHidden
    ? h`<span class="money" aria-label="Valor oculto">••••</span>`
    : h`<span class="money">${brl(cents)}</span>`;

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

export function monthSpentCents(ym) {
  const totals = expenseBudgetByCategory(S.finance.tx, ym, today(), finStartDay()).total;
  let sum = 0;
  for (const [, cents] of totals) sum += cents;
  return sum;
}

export function monthBudgetStatus(ym) {
  return totalBudgetStatus(monthSpentCents(ym), S.settings.prefs.financeMonthBudgetCents);
}

// Planos › Orçamento: um valor para o mês inteiro, além dos limites por categoria.
export function finMonthBudgetCard(ym) {
  const status = monthBudgetStatus(ym);
  const editing = ui.finMonthBudgetEditing || !status;
  const monthLabel = MONTHS[Number(ym.slice(5, 7)) - 1] || 'mês';
  const pct = status ? Math.min(100, Math.round(status.ratio * 100)) : 0;
  return h`<section class="card finance-month-budget" aria-labelledby="finance-month-budget-title">
    <div class="head"><h2 id="finance-month-budget-title">Orçamento do mês</h2>${
      status && !editing
        ? h`<button type="button" class="btn ghost sm" data-action="month-budget-edit">Mudar</button>`
        : ''
    }</div>
    ${
      status
        ? h`<div class="row budget-total-row"><b>${money(status.spent)}</b><span class="small muted">de
          ${money(status.budget)} em ${monthLabel}</span></div>
          <div class="bar ${status.passed ? 'over' : pct >= 80 ? 'near' : ''}" role="progressbar"
            aria-label="Orçamento do mês usado" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span
            style="width:${pct}%"></span></div>
          <p class="small budget-summary-note ${status.passed ? 'err' : 'muted'}">${
            status.passed
              ? h`Passou ${money(status.over)} do orçamento do mês.`
              : h`Faltam ${money(status.remaining)} para chegar no orçamento.`
          }</p>`
        : h`<p class="small muted">Um valor para todos os gastos do mês. Quando passar, o Mês avisa.</p>`
    }
    ${
      editing
        ? h`<form class="finance-month-budget-form" data-form="finance-month-budget">
          <label class="f-label" for="finance-month-budget-input">Quanto quer gastar por mês</label>
          <div class="row"><input id="finance-month-budget-input" name="amount" inputmode="decimal" autocomplete="off"
            placeholder="R$ 3.000,00" value="${status ? (status.budget / 100).toFixed(2).replace('.', ',') : ''}"
            required><button type="submit" class="btn primary sm">Salvar</button>${
              status
                ? h`<button type="button" class="btn ghost sm" data-action="month-budget-clear">Tirar</button>`
                : ''
            }</div></form>`
        : ''
    }
  </section>`;
}

// Planos › Orçamento: o mês pode começar no dia do salário (vale para Mês, limites e relatórios).
export function finMonthStartCard() {
  const day = finStartDay();
  const options = Array.from({ length: 31 }, (_, index) => index + 1);
  return h`<section class="card finance-month-start" aria-labelledby="finance-month-start-title">
    <div class="head"><h2 id="finance-month-start-title">Quando o seu mês começa</h2></div>
    <p class="small muted">Se o salário cai no dia 5, escolha 5: o mês de dezembro vai de 5 de dezembro a 4 de
      janeiro, e os limites e o orçamento seguem esse período.</p>
    <label class="f-label" for="finance-month-start-input">O mês começa no dia</label>
    <select id="finance-month-start-input" class="finance-month-start-select" data-change="finance-month-start">${options.map(
      (option) =>
        h`<option value="${option}" ${option === day ? raw('selected') : ''}>${option === 1 ? '1 (mês do calendário)' : option}</option>`,
    )}</select>
  </section>`;
}

// Mês: faixa quando o gasto passa do orçamento total (só no mês atual).
export function monthBudgetNotice(ym) {
  if (ym !== thisFinMonth()) return '';
  const status = monthBudgetStatus(ym);
  if (!status?.passed) return '';
  return h`<p class="screen-insight finance-budget-passed" role="status">${icon('alert', 16)}<span>Você passou
    <b>${money(status.over)}</b> do orçamento do mês.</span><button type="button" class="screen-sec-link"
    data-action="fin-go" data-t="orcamento" data-sub="limites">Ver orçamento</button></p>`;
}

// Mês: "Parece fixo" para gastos que se repetem.
export function finFixedSuggestions() {
  const candidates = fixedCandidates(S.finance.tx, {
    recurring: S.finance.recurring || [],
    notFixed: S.settings.prefs.financeNotFixed || [],
    todayIso: today(),
    limit: 2,
  });
  if (!candidates.length) return '';
  return h`<section class="card finance-fixed-suggest" aria-labelledby="finance-fixed-suggest-title">
    <h2 id="finance-fixed-suggest-title" class="sr">Gastos que parecem fixos</h2>
    <ul class="finance-fixed-list">${candidates.map(
      (item) => h`<li><span class="finance-fixed-suggest-icon" aria-hidden="true">${icon('repeat', 18)}</span><span
        class="grow"><b>${item.desc}</b><small>${money(item.cents)} em ${item.months} meses seguidos. Quer que
        entre nos fixos?</small></span><span class="finance-fixed-suggest-actions"><button type="button"
        class="btn sm primary" data-action="fixed-accept" data-id="${item.latestId}">Virar fixo</button><button
        type="button" class="btn sm ghost" data-action="fixed-decline" data-key="${item.key}">Não é fixo</button></span></li>`,
    )}</ul>
  </section>`;
}
