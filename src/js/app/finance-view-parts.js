import { esc, h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { shortDate, today } from '../utils/dates.js';
import { installmentSummary as summarizeInstallments } from '../features/finance/calculations.js';
import { installmentLabel } from '../features/finance/month-plans.js';
import { halfSun } from '../utils/half-sun.js';
import { extractFinanceTags, stripFinanceTags } from '../features/finance/quick-entry.js';
import { BANKS, OTHER_BANK } from './core.js';
import { areaEmpty, brl, cap, expenseTitle, money } from './shell.js';
import { S, ui } from './state.js';
import { catMeta, ACC_ICON, isPaid, isCredit, accById, accName, ymLabel } from './finance-view-base.js';
import { thisFinMonth } from './finance-period.js';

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
    : catChip({ c: '#6f8c5b', i: ACC_ICON[account.type] || 'bank' });
}
export function finRow(t, { showDate = false } = {}) {
  const meta = catMeta(t),
    acc = accById(t.accountId),
    paid = isPaid(t),
    tr = t.type === 'tr',
    statement = !!t.statement;
  const installment = !!t.groupId && !t.recId;
  // Compra parcelada: a linha diz qual parcela é ("Parcela 3 de 10"), sem o "(3/10)" no nome.
  const parcel = installment
    ? installmentLabel(summarizeInstallments(S.finance.tx, t.id, accById, today().slice(0, 7)))
    : '';
  // Linha compacta em três níveis: nome e valor; data, conta e parcela; categoria, detalhes e situação.
  const accountText = tr
    ? h`<span class="user-value">${accName(t.accountId)} → ${accName(t.toAccountId)}</span>`
    : h`<span class="user-value">${accName(t.accountId)}</span>`;
  const rawTitle =
    t.type === 'out' ? expenseTitle(t.desc || t.category) : t.desc || (tr ? 'Transferência' : t.category);
  const tags = extractFinanceTags(t.desc);
  const cleanTitle =
    stripFinanceTags(rawTitle) || (t.type === 'out' ? expenseTitle(t.category) : t.category) || rawTitle;
  const title = parcel ? cleanTitle.replace(/\s*\(\d+\/\d+\)$/, '') : cleanTitle;
  const details = statement
    ? ['Fatura do cartão']
    : [
        tr ? '' : h`<span class="expense-name">${expenseTitle(t.category)}</span>`,
        paid && t.settledDate && t.settledDate !== t.date
          ? `${t.type === 'in' ? 'recebido' : 'pago'} em ${shortDate(t.settledDate)}`
          : '',
        (t.type === 'out' || t.invoiceInstallment) && t.interestCents != null
          ? t.interestCents === 0
            ? 'Sem juros'
            : h`Juros ${money(t.interestCents)}`
          : '',
        t.type === 'out' && t.anticipatedDate ? `Antecipada em ${shortDate(t.anticipatedDate)}` : '',
        t.type === 'out' && t.back
          ? t.back.done
            ? 'Já voltou'
            : h`Voltam ${money(t.back.cents)}${t.back.from ? h` de <span class="user-value">${t.back.from}</span>` : ''}`
          : '',
      ].filter(Boolean);
  const canToggle = !statement && (t.invoiceInstallment || (!tr && !isCredit(acc)));
  const paymentAction = t.invoiceInstallment
    ? paid
      ? 'Voltar parcela da fatura para pendente'
      : 'Marcar parcela da fatura como paga'
    : t.type === 'in'
      ? 'Marcar como recebido'
      : 'Marcar como pago';
  return h`<li class="fr ${paid ? '' : 'pend'}" data-k="${t.id}">
    <button class="fr-main" data-action="${statement ? 'fin-go' : installment ? 'installment-open' : 'edit-tx'}" ${
      statement ? raw('data-t="contas" data-sub="cartoes"') : h`data-id="${t.id}"`
    }
      aria-label="${statement ? 'Ver a fatura do cartão' : installment ? 'Ver resumo da parcela' : 'Editar lançamento'} ${t.type === 'out' ? 'despesa' : t.type === 'in' ? 'receita' : 'transferência'} de ${brl(t.cents)}: ${title}">${catChip(meta)}
      <span class="grow"><span class="fr-line1"><span class="ttl ${t.type === 'out' ? 'expense-name' : ''}">${title}${
        tags.length ? tags.map((tag) => h` <span class="fin-tag-pill">#${tag}</span>`) : ''
      }${ui.unsynced?.finance?.has(t.id) ? h`<span class="unsynced-dot" title="Ainda não enviado"><span class="sr"> (ainda não enviado)</span></span>` : ''}</span><span
        class="amt ${t.type}">${t.type === 'in' ? '+' : t.type === 'out' ? '−' : ''}${money(t.cents)}</span></span><span
        class="meta2"><span class="fr-line2">${
          showDate ? h`<span class="tx-date">${t.date === today() ? 'Hoje' : shortDate(t.date)}</span> · ` : ''
        }${accountText}${parcel ? h` · ${parcel}` : ''}</span>${
          details.length || !paid
            ? h`<span class="fr-line3">${
                details.length ? h`<span>${details.map((part, i) => h`${i ? ' · ' : ''}${part}`)}</span>` : ''
              }${
                !paid
                  ? h`<span class="m-warn">${t.type === 'in' ? 'A receber' : 'A pagar'}${t.date < today() ? ' · atrasado' : ''}</span>`
                  : ''
              }</span>`
            : ''
        }</span></span></button>
    ${
      canToggle
        ? h`<button class="pk ${paid ? 'on' : ''}" role="switch" aria-checked="${paid ? 'true' : 'false'}"
      data-action="tx-paid" data-id="${t.id}" aria-label="${paymentAction}: ${title}"
      title="${paymentAction}">${icon('check', 16)}</button>`
        : h`<span class="pk-sp pk-badge" aria-hidden="true" title="${tr ? 'Transferência' : statement ? 'Fatura do cartão' : 'Compra no cartão'}">${icon(tr ? 'transfer' : 'card', 15)}</span>`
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
  const totalLeft = plans.reduce((sum, { summary }) => sum + summary.remainingCents, 0);
  return h`<section class="card finance-installments" aria-labelledby="finance-installments-title">
    <div class="head"><div><h2 id="finance-installments-title">Parcelas</h2>
      <p class="small muted">${
        plans.length
          ? h`Total ainda a pagar em parcelas: <b>${money(totalLeft)}</b>`
          : 'Registre uma despesa parcelada para acompanhar aqui o que falta e quando termina.'
      }</p></div></div>
    ${
      plans.length
        ? h`<ul class="finance-installment-suns">${plans.map(({ transaction, summary }) => {
            const title = (transaction.desc || transaction.category || 'Série parcelada').replace(
              /\s+\(\d+\/\d+\)$/,
              '',
            );
            const total = summary.installments.length;
            const done = total - summary.remainingCount;
            return h`<li><button type="button" class="finance-installment-plan" data-action="installment-open"
              data-id="${transaction.id}" aria-label="Ver parcelas de ${title}">
        ${halfSun({
          value: done,
          total,
          size: 'sm',
          label: `${title}: ${done} de ${total} parcelas pagas`,
          big: String(done),
          unit: ` de ${total}`,
          className: 'finance-installment-sun',
        })}
        <span class="grow"><b>${title}</b><small>Faltam ${summary.remainingCount}, ${money(summary.remainingCents)}.
          Termina em ${ymLabel(summary.endDate.slice(0, 7)).toLowerCase()}.</small></span>${icon('chevRight', 16)}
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
      ui.finMonth !== thisFinMonth()
        ? h`<button
    class="btn sm" type="button" data-action="fin-month" data-n="0" aria-label="Voltar para o mês atual"
    title="Voltar para o mês atual">Hoje</button>`
        : ''
    }<button class="ibtn" data-action="fin-month" data-n="1"
    aria-label="Próximo mês">${icon('chevRight', 20)}</button></div>`;
// Finanças em quatro abas (protótipo): Resumo, Gastos, Contas e Extrato.
// Cada aba tem a sua segunda fileira dentro do próprio painel.
export const FIN_TABS = [
  ['resumo', 'Resumo'],
  ['extrato', 'Extrato'],
  ['contas', 'Contas'],
  ['metas', 'Metas'],
];
export const FIN_VIEWS = new Set(['resumo', 'contas', 'metas', 'gastos', 'extrato']);
export const finSectionPicker = () => {
  // Normaliza os nomes antigos de aba que ainda possam chegar aqui.
  const raw = ui.finTab;
  // Metas mora dentro do Resumo (ui.finResumoTab) mas tem aba própria; Gastos abre a partir do Resumo.
  const key =
    raw === 'metas' || (raw === 'resumo' && ui.finResumoTab === 'metas')
      ? 'metas'
      : raw === 'gastos'
        ? 'resumo'
        : raw === 'lancamentos'
          ? 'extrato'
          : raw === 'planejamento'
            ? 'gastos'
            : FIN_TABS.some(([id]) => id === raw)
              ? raw
              : 'resumo';
  return h`<div class="seg fin-main-seg" role="group"
    aria-label="Finanças">${FIN_TABS.map(
      ([id, name]) => h`<button type="button" class="${id === key ? 'is-active' : ''}"
    data-action="fin-tab" data-t="${id}" aria-pressed="${String(id === key)}">${name}</button>`,
    )}</div>`;
};
export const FIN_ACCOUNT_TABS = [
  ['contas', 'Contas'],
  ['cartoes', 'Cartões'],
];
export const FIN_PLAN_TABS = [
  ['limites', 'Orçamento'],
  ['objetivos', 'Objetivos'],
  ['compromissos', 'Fixos e parcelas'],
  ['simular', 'Simular'],
  ['previsao', 'Previsão'],
  ['cartoes', 'Cartões'],
  ['relatorios', 'Relatórios'],
];
export const FIN_REPORT_TABS = [
  ['resumo', 'Resumo'],
  ['projecao', 'Projeção'],
  ['categorias', 'Por categoria'],
  ['comparar', 'Comparar meses'],
  ['ano', 'Ano e imposto de renda'],
];
// Quatro abas: as consultas (previsão, simulação, cartões e relatórios) ficam juntas em Análises.
const FIN_ANALYSIS_TABS = ['previsao', 'simular', 'cartoes', 'relatorios'];
export const finPlanPicker = (counts) => {
  const active = FIN_PLAN_TABS.some(([id]) => id === ui.finPlanTab) ? ui.finPlanTab : 'limites';
  const inAnalysis = FIN_ANALYSIS_TABS.includes(active);
  const tabs = [
    ...FIN_PLAN_TABS.filter(([id]) => !FIN_ANALYSIS_TABS.includes(id)).map(([id, label]) => [
      id,
      id === 'compromissos' ? 'Fixos' : label,
    ]),
    [inAnalysis ? active : FIN_ANALYSIS_TABS[0], 'Análises'],
  ];
  return h`<div class="tabs finance-sub-tabs finance-plan-tabs" role="tablist"
    aria-label="Seções de planejamento">${tabs.map(
      ([id, label]) => h`<button type="button"
    class="tab finance-plan-option" role="tab" id="fin-plan-tab-${id}" aria-controls="fin-plan-panel"
    tabindex="${active === id ? '0' : '-1'}" data-action="fin-plan-tab" data-t="${id}"
    aria-selected="${active === id}">${label}${counts[id] ? h`<span class="fin-tab-count">${counts[id]}</span>` : ''}</button>`,
    )}</div>${
      inAnalysis
        ? h`<label class="finance-report-picker"><span class="small muted">Ver</span><select
      data-change="fin-analysis">${FIN_ANALYSIS_TABS.map(
        (id) =>
          h`<option value="${id}" ${id === active ? raw('selected') : ''}>${FIN_PLAN_TABS.find(([key]) => key === id)[1]}</option>`,
      )}</select></label>`
        : ''
    }`;
};
export const finReportPicker = () => {
  const active = FIN_REPORT_TABS.some(([id]) => id === ui.finReportTab) ? ui.finReportTab : 'resumo';
  return h`<label class="finance-report-picker"><span class="small muted">Relatório</span><select
    data-change="fin-report">${FIN_REPORT_TABS.map(
      ([id, label]) => h`<option value="${id}" ${id === active ? raw('selected') : ''}>${label}</option>`,
    )}</select></label>`;
};
