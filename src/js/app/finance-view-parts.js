import { esc, h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { shortDate, today } from '../utils/dates.js';
import { installmentSummary as summarizeInstallments } from '../features/finance/calculations.js';
import { extractFinanceTags, stripFinanceTags } from '../features/finance/quick-entry.js';
import { BANKS, OTHER_BANK, plural } from './core.js';
import { areaEmpty, brl, cap, expenseTitle, money, tabLabel } from './shell.js';
import { S, ui } from './state.js';
import { catMeta, ACC_ICON, isPaid, isCredit, accById, accName, ymLabel } from './finance-view-base.js';

// Finanças: gráfico de rosca, linhas de lançamento, parcelas, navegação e abas
export function donut(items, total, label) {
  let off = 0;
  const segs = items
    .map((it) => {
      const p = (it.v / total) * 100,
        visible = Math.max(0, p - 1.25);
      const s = `<circle class="donut-segment" cx="21" cy="21" r="15.9155" fill="none" stroke="${it.c}" stroke-width="6"
        stroke-dasharray="${visible.toFixed(2)} ${(100 - visible).toFixed(2)}"
        stroke-dashoffset="${(25 - off).toFixed(2)}"
        tabindex="0"><title>${esc(it.label || label)}: ${esc(brl(it.v))} (${Math.round(p)}%)</title></circle>`;
      off += p;
      return s;
    })
    .join('');
  return raw(
    `<svg class="donut" viewBox="0 0 42 42" role="img" aria-label="${esc(label)}"><circle cx="21" cy="21" r="15.9155"
      fill="none" stroke="var(--soft2)" stroke-width="6"/>${segs}</svg>`,
  );
}

// componentes
export const catChip = (meta) => h`<span class="ci" style="--c:${meta.c}">${icon(meta.i, 18)}</span>`;
export function accountChip(account) {
  const bank = account.bank !== OTHER_BANK && Object.hasOwn(BANKS, account.bank) ? BANKS[account.bank] : null;
  return bank
    ? h`<span class="bank-logo" aria-hidden="true"><img src="${bank.logo}" alt=""></span>`
    : catChip({ c: '#5fa68a', i: ACC_ICON[account.type] || 'bank' });
}
export function finRow(t, { showDate = false } = {}) {
  const meta = catMeta(t),
    acc = accById(t.accountId),
    paid = isPaid(t),
    tr = t.type === 'tr';
  const installment = !!t.groupId && !t.recId;
  const sub = tr
    ? h`<span class="user-value">${accName(t.accountId)} → ${accName(t.toAccountId)}</span>`
    : h`<span class="expense-name">${expenseTitle(t.category)}</span> · <span
      class="user-value">${accName(t.accountId)}</span>`;
  const rawTitle =
    t.type === 'out' ? expenseTitle(t.desc || t.category) : t.desc || (tr ? 'Transferência' : t.category);
  const tags = extractFinanceTags(t.desc);
  const title = stripFinanceTags(rawTitle) || (t.type === 'out' ? expenseTitle(t.category) : t.category) || rawTitle;
  const canToggle = t.invoiceInstallment || (!tr && !isCredit(acc));
  const paymentAction = t.invoiceInstallment
    ? paid
      ? 'Voltar parcela da fatura para pendente'
      : 'Marcar parcela da fatura como paga'
    : t.type === 'in'
      ? 'Marcar como recebido'
      : 'Marcar como pago';
  return h`<li class="fr ${paid ? '' : 'pend'}" data-k="${t.id}">
    <button class="fr-main" data-action="${installment ? 'installment-open' : 'edit-tx'}" data-id="${t.id}"
      aria-label="${installment ? 'Ver resumo da parcela' : 'Editar lançamento'} ${t.type === 'out' ? 'despesa' : t.type === 'in' ? 'receita' : 'transferência'} de ${brl(t.cents)}: ${title}">${catChip(meta)}
      <span class="grow"><span class="ttl ${t.type === 'out' ? 'expense-name' : ''}">${title}${
        tags.length ? tags.map((tag) => h` <span class="fin-tag-pill">#${tag}</span>`) : ''
      }</span><span
        class="meta2">${
          showDate
            ? h`<span
        class="tx-date">${t.date === today() ? 'Hoje' : shortDate(t.date)}</span> · `
            : ''
        }${sub}${paid && t.settledDate && t.settledDate !== t.date ? h` · ${t.type === 'in' ? 'recebido' : 'pago'} em ${shortDate(t.settledDate)}` : ''}${t.type === 'out' || t.invoiceInstallment ? (t.interestCents != null ? h` · ${t.interestCents === 0 ? 'Sem juros' : h`Juros ${money(t.interestCents)}`}` : '') : ''}${t.type === 'out' && t.anticipatedDate ? h` · Antecipada em ${shortDate(t.anticipatedDate)}` : ''}${
          !paid
            ? h` <span
        class="m-warn">${t.type === 'in' ? 'A receber' : 'A pagar'}${t.date < today() ? ' · atrasado' : ''}</span>`
            : ''
        }</span></span>
      <span class="amt ${t.type}">${t.type === 'in' ? '+' : t.type === 'out' ? '−' : ''}${money(t.cents)}</span></button>
    ${
      canToggle
        ? h`<button class="pk ${paid ? 'on' : ''}" role="switch" aria-checked="${paid ? 'true' : 'false'}"
      data-action="tx-paid" data-id="${t.id}" aria-label="${paymentAction}: ${title}"
      title="${paymentAction}">${icon('check', 16)}</button>`
        : h`<span class="pk-sp pk-badge" aria-hidden="true" title="${tr ? 'Transferência' : 'Compra no cartão'}">${icon(tr ? 'transfer' : 'card', 15)}</span>`
    }
  </li>`;
}
export function financeInstallmentPlans() {
  const month = today().slice(0, 7),
    plans = new Map();
  S.finance.tx.forEach((transaction) => {
    if (!transaction.groupId || transaction.recId) return;
    const summary = summarizeInstallments(S.finance.tx, transaction.id, accById, month);
    if (!summary?.remainingCount) return;
    const key = JSON.stringify([
      transaction.groupId,
      transaction.type,
      transaction.accountId,
      transaction.toAccountId || '',
    ]);
    if (plans.has(key)) return;
    const next = summary.installments.find((item) =>
      summary.cardPurchase ? item.date.slice(0, 7) >= month : !isPaid(item),
    );
    if (next) plans.set(key, { transaction: next, summary });
  });
  return [...plans.values()].sort((a, b) => a.summary.endDate.localeCompare(b.summary.endDate));
}
export function finInstallments() {
  const plans = financeInstallmentPlans();
  return h`<section class="card finance-installments" aria-labelledby="finance-installments-title">
    <div class="head"><div><h2 id="finance-installments-title">Parcelamentos em andamento</h2>
      <p class="small muted">${
        plans.length
          ? 'Veja quantas parcelas faltam, o valor restante e quando cada série termina.'
          : 'Registre uma despesa parcelada para acompanhar aqui o que falta e quando termina.'
      }</p></div></div>
    ${
      plans.length
        ? h`<ul class="list">${plans.map(({ transaction, summary }) => {
            const title = (transaction.desc || transaction.category || 'Série parcelada').replace(
              /\s+\(\d+\/\d+\)$/,
              '',
            );
            return h`<li><button type="button" class="finance-installment-plan" data-action="installment-open"
              data-id="${transaction.id}" aria-label="Ver parcelas de ${title}">
        <span class="finance-installment-mark" aria-hidden="true">${icon('repeat', 18)}</span>
        <span class="grow"><b>${title}</b><small>${summary.remainingCount} ${plural(summary.remainingCount, 'parcela restante', 'parcelas restantes')} · termina ${shortDate(summary.endDate)}</small></span>
        <span class="finance-installment-value"><small>Valor restante</small><b>${money(summary.remainingCents)}</b></span>${icon('chevRight', 16)}
      </button></li>`;
          })}</ul>`
        : areaEmpty(
            'Nenhuma série parcelada em andamento.',
            'Acompanhe aqui o valor restante e as próximas datas de uma despesa parcelada.',
            h`<button type="button" class="btn primary"
              data-action="tx-new-installment">${icon('plus', 16)}Registrar compra parcelada</button>`,
            'repeat',
            'h3',
            'finance-installments-empty-state',
          )
    }
  </section>`;
}
export const monthNav = () =>
  h`<div class="mnav"><button class="ibtn" data-action="fin-month" data-n="-1"
    aria-label="Mês anterior">${icon('chevLeft', 20)}</button><span class="mlabel"
    aria-live="polite">${cap(ymLabel(ui.finMonth))}</span>${
      ui.finMonth !== today().slice(0, 7)
        ? h`<button
    class="btn sm" type="button" data-action="fin-month" data-n="0" aria-label="Voltar para o mês atual"
    title="Voltar para o mês atual">Hoje</button>`
        : ''
    }<button class="ibtn" data-action="fin-month" data-n="1"
    aria-label="Próximo mês">${icon('chevRight', 20)}</button></div>`;
export const FIN_TABS = [
  ['resumo', 'Visão geral', 'home'],
  ['lancamentos', 'Movimentações', 'list'],
  ['contas', 'Contas e cartões', 'bank'],
  ['planejamento', 'Planejamento', 'target'],
  ['relatorios', 'Relatórios', 'pie'],
];
export const finSectionPicker = () => {
  const [key] = FIN_TABS.find(([id]) => id === ui.finTab) || FIN_TABS[0];
  return h`<div class="tabs fin-section-menu" role="tablist"
    aria-label="Seções de Finanças">${FIN_TABS.map(
      ([id, name, sectionIcon]) => h`<button type="button"
    class="tab fin-section-option" role="tab" id="fin-tab-${id}" aria-controls="fin-panel"
    tabindex="${id === key ? '0' : '-1'}" data-action="fin-tab" data-t="${id}"
    aria-selected="${id === key}">${icon(sectionIcon, 18)}${tabLabel(name)}</button>`,
    )}</div>`;
};
export const FIN_ACCOUNT_TABS = [
  ['contas', 'Contas'],
  ['cartoes', 'Cartões'],
];
export const FIN_PLAN_TABS = [
  ['limites', 'Limites'],
  ['objetivos', 'Objetivos'],
  ['compromissos', 'Fixos e parcelas'],
];
export const FIN_REPORT_TABS = [
  ['resumo', 'Resumo'],
  ['projecao', 'Projeção'],
  ['categorias', 'Por categoria'],
  ['comparar', 'Comparar meses'],
];
export const finAccountPicker = () => {
  const active = ui.finAccountTab === 'cartoes' ? 'cartoes' : 'contas';
  const counts = {
    contas: S.finance.accounts.filter((account) => !isCredit(account)).length,
    cartoes: S.finance.accounts.filter(isCredit).length,
  };
  return h`<div class="tabs finance-account-tabs" role="tablist"
    aria-label="Contas e cartões">${FIN_ACCOUNT_TABS.map(
      ([id, label]) => h`<button type="button"
    class="tab finance-account-option" role="tab" id="fin-account-tab-${id}" aria-controls="fin-account-panel"
    tabindex="${active === id ? '0' : '-1'}" data-action="fin-account-tab" data-t="${id}"
    aria-selected="${active === id}">${label}${counts[id] ? h`<span class="fin-tab-count">${counts[id]}</span>` : ''}</button>`,
    )}</div>`;
};
export const finPlanPicker = (counts) => {
  const active = FIN_PLAN_TABS.some(([id]) => id === ui.finPlanTab) ? ui.finPlanTab : 'limites';
  return h`<div class="tabs finance-sub-tabs finance-plan-tabs" role="tablist"
    aria-label="Seções de planejamento">${FIN_PLAN_TABS.map(
      ([id, label]) => h`<button type="button"
    class="tab finance-plan-option" role="tab" id="fin-plan-tab-${id}" aria-controls="fin-plan-panel"
    tabindex="${active === id ? '0' : '-1'}" data-action="fin-plan-tab" data-t="${id}"
    aria-selected="${active === id}">${label}${counts[id] ? h`<span class="fin-tab-count">${counts[id]}</span>` : ''}</button>`,
    )}</div>`;
};
export const finReportPicker = () => {
  const active = FIN_REPORT_TABS.some(([id]) => id === ui.finReportTab) ? ui.finReportTab : 'resumo';
  return h`<div class="tabs finance-sub-tabs finance-report-tabs" role="tablist"
    aria-label="Seções de relatórios">${FIN_REPORT_TABS.map(
      ([id, label]) => h`<button type="button"
    class="tab finance-report-option" role="tab" id="fin-report-tab-${id}" aria-controls="fin-report-panel"
    tabindex="${active === id ? '0' : '-1'}" data-action="fin-report-tab" data-t="${id}"
    aria-selected="${active === id}">${label}</button>`,
    )}</div>`;
};
