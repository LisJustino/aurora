import { h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { pk, shortDate, today } from '../utils/dates.js';
import { cardInvoice as calculateCardInvoice } from '../features/finance/calculations.js';
import { ACCOUNT_TYPES } from '../features/finance/accounts.js';
import { bankCardStyle, BANKS, OTHER_BANK, plural } from './core.js';
import { areaEmpty, brl, cap, empty, money } from './shell.js';
import { S, ui } from './state.js';
import {
  isPaid,
  isCredit,
  accountDisplayName,
  accountOptionLabel,
  shiftMonth,
  ymLabel,
  accBalance,
  netBalance,
  cardInfo,
  cardStatements,
  cardDueLabel,
} from './finance-view-base.js';
import { accountChip, finRow } from './finance-view-parts.js';
import { areaLinks } from '../utils/area-tabs.js';
import { routePathFor } from '../core/router.js';
import { financePagePath } from '../features/finance/pages.js';
import { cardBestDay, cardLimitByMonth } from './finance-tools.js';

// Finanças: aba Contas e cartões
function invoiceStatusBadge(invoice, todayIso) {
  if (!invoice.total) return h`<span class="badge">Sem compras</span>`;
  if (invoice.remainingCents === 0) return h`<span class="badge ok">Paga</span>`;
  if (invoice.paidCents > 0) return h`<span class="badge warn">Parcial</span>`;
  if (invoice.dueDate && invoice.dueDate < todayIso) return h`<span class="badge bad">Vencida</span>`;
  if (invoice.dueDate && invoice.dueDate === todayIso) return h`<span class="badge warn">Vence hoje</span>`;
  if (invoice.closingDate && invoice.closingDate <= todayIso) return h`<span class="badge warn">Fechada</span>`;
  return h`<span class="badge ok">Aberta</span>`;
}
function creditCardCard(card, paymentAccounts) {
  const info = cardInfo(card),
    percent = info.percent,
    barPercent = Math.min(100, percent),
    currentPercent = card.limitCents ? Math.min(100, Math.round((info.currentDueCents / card.limitCents) * 100)) : 0,
    futurePercent = card.limitCents ? Math.max(0, Math.min(100 - currentPercent, barPercent - currentPercent)) : 0;
  const shift = ui.finInvoiceShift?.[card.id] || 0;
  const month = shiftMonth(info.ym, shift);
  const invoice = calculateCardInvoice(S.finance, card, month, { shiftMonth, parseDate: pk });
  const dates = [
    invoice.closingDate ? `fecha ${shortDate(invoice.closingDate)}` : '',
    invoice.dueDate ? `vence ${shortDate(invoice.dueDate)}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const scheduledInstallments = S.finance.tx.filter(
    (transaction) => transaction.invoiceInstallment && transaction.toAccountId === card.id && !isPaid(transaction),
  );
  const scheduledTotal = scheduledInstallments.reduce((sum, transaction) => sum + transaction.cents, 0);
  const bankName =
    card.bank === OTHER_BANK
      ? 'outro banco / não listado'
      : Object.hasOwn(BANKS, card.bank)
        ? BANKS[card.bank].name
        : card.bank;
  const paymentAccount = paymentAccounts.find((account) => account.id === card.linkedAccountId);
  const name = accountDisplayName(card);
  const brand = card.bank && card.bank !== OTHER_BANK && Object.hasOwn(BANKS, card.bank) ? BANKS[card.bank].name : '';
  const days = [card.closingDay ? 'Fecha dia ' + card.closingDay : '', card.dueDay ? 'vence dia ' + card.dueDay : '']
    .filter(Boolean)
    .join(' · ');
  return h`<li class="cc" data-card-id="${card.id}"><div class="cc-face fin-wallet-card" style="${bankCardStyle(card.bank)}"><span
    class="fin-wallet-card-top"><span class="fin-wallet-card-bank">${brand || 'Cartão'}</span><i
    class="fin-wallet-card-chip" aria-hidden="true"></i></span><span class="cc-face-name">${name}</span><span
    class="cc-face-foot"><span class="fin-wallet-card-foot">${days ? cap(days) : ''}</span>${cardDueLabel(info.due)}</span><button
    class="ibtn cc-face-edit" data-action="acct-edit" data-id="${card.id}"
    aria-label="Editar cartão ${name}${bankName ? ', ' + bankName : ''}">${icon('pencil', 18)}</button></div>
    <div class="cc-invoice-inline">
      <div class="cc-invoice-nav">
        <button type="button" class="ibtn" data-action="invoice-shift" data-id="${card.id}"
          data-d="-1" aria-label="Fatura anterior do cartão ${name}">${icon('chevLeft', 18)}</button>
        <span class="cc-invoice-title"><b>Fatura de ${cap(ymLabel(month))}</b>${dates ? h`<small>${dates}</small>` : ''}</span>
        <button type="button" class="ibtn" data-action="invoice-shift" data-id="${card.id}" data-d="1"
          aria-label="Próxima fatura do cartão ${name}">${icon('chevRight', 18)}</button>
      </div>
      <div class="cc-metrics">
        <div class="cc-metric-main">
          <span class="small muted">Valor da fatura ${invoiceStatusBadge(invoice, today())}</span>
          <b class="cc-v">${money(invoice.total)}</b>
          ${
            invoice.paidCents > 0 && invoice.remainingCents > 0
              ? h`<small class="small muted">Pago ${money(invoice.paidCents)} · restam ${money(invoice.remainingCents)}</small>`
              : ''
          }
        </div>
      </div>
    </div>
    ${
      card.limitCents
        ? h`<div class="cc-limit-block">
            <div class="bar cc-limit-bar ${percent >= 100 ? 'over' : percent >= 80 ? 'near' : ''}" role="progressbar"
              aria-valuenow="${barPercent}" aria-valuemin="0" aria-valuemax="100"
              aria-label="Limite usado do cartão ${name}: ${percent}% comprometido">${
                currentPercent > 0
                  ? h`<span class="cc-limit-seg cc-limit-seg--current" style="width:${currentPercent}%"></span>`
                  : ''
              }${
                futurePercent > 0
                  ? h`<span class="cc-limit-seg cc-limit-seg--future" style="width:${futurePercent}%"></span>`
                  : ''
              }</div>
            <p class="cc-limit-line small muted">${money(info.used)} de ${money(card.limitCents)}${
              info.overLimitCents > 0
                ? h` · <b class="m-bad">${money(info.overLimitCents)} acima do limite</b>`
                : h` · ${money(info.avail)} disponível`
            }</p>
          </div>`
        : info.futureCommittedCents > 0
          ? h`<p class="small muted">Em aberto: ${money(info.used)} (${money(info.currentDueCents)} até este ciclo · ${money(info.futureCommittedCents)} em ${info.futureCount} ${plural(info.futureCount, 'parcela futura', 'parcelas futuras')}).</p>`
          : ''
    }
    ${cardLimitByMonth(card)}
    <details class="cc-invoice" id="d-invoice-${card.id}" ${ui.openDetails[`invoice-${card.id}`] ? raw('open') : ''}>
      <summary><span>${
        invoice.purchases.length
          ? `Ver ${invoice.purchases.length} ${plural(invoice.purchases.length, 'compra', 'compras')} desta fatura`
          : 'Nenhuma compra nesta fatura'
      }${invoice.installmentCount ? ` (${invoice.installmentCount} ${plural(invoice.installmentCount, 'parcela', 'parcelas')})` : ''}</span>${icon('chevDown', 14)}</summary>
      ${
        invoice.purchases.length
          ? h`<ul class="list cc-invoice-list">${invoice.purchases.map((transaction) => finRow(transaction, { showDate: true }))}</ul>`
          : empty('Nenhuma compra nesta fatura', 'As compras feitas no cartão neste período aparecem aqui.', '', 'card')
      }
    </details>
    <details class="cc-invoice" id="d-more-${card.id}" ${ui.openDetails[`more-${card.id}`] ? raw('open') : ''}>
      <summary><span>Melhor dia de compra e pagamento</span>${icon('chevDown', 14)}</summary>
      ${cardBestDay(card)}
      ${
        paymentAccount
          ? h`<p class="small muted">Conta preferencial para pagamento: <span
        class="user-value">${accountOptionLabel(paymentAccount)}</span></p>`
          : ''
      }
      ${
        scheduledInstallments.length
          ? h`<p
        class="small muted">${scheduledInstallments.length} ${plural(scheduledInstallments.length, 'parcela de fatura programada', 'parcelas de fatura programadas')} · ${money(scheduledTotal)} pendentes. Não descontadas do saldo da conta.</p>`
          : ''
      }
    </details>
    <div class="row cc-actions"><button type="button" class="btn sm primary" data-action="tx-new-card"
      data-id="${card.id}">${icon('plus', 15)}Nova compra</button><button type="button" class="btn sm"
      data-action="pay-inv" data-id="${card.id}" ${info.used > 0 && paymentAccounts.length ? '' : raw('disabled')}>Pagar fatura</button></div></li>`;
}
function accountRow(account) {
  const balance = accBalance(account);
  const bank =
    account.bank === OTHER_BANK
      ? 'outro banco / não listado'
      : Object.hasOwn(BANKS, account.bank)
        ? BANKS[account.bank].name
        : account.bank;
  const name = accountDisplayName(account);
  return h`<li class="area-sum-line"><button type="button" class="area-sum-row" data-action="acct-statement"
    data-id="${account.id}" aria-label="Ver extrato da conta ${name}${bank ? ', ' + bank : ''}, ${
      balance < 0 ? 'saldo negativo de ' + brl(Math.abs(balance)) : 'saldo ' + brl(balance)
    }">${accountChip(account)}<span class="grow">${name}<small>${ACCOUNT_TYPES[account.type] || account.type}${
      bank ? h` · <span class="user-value">${bank}</span>` : ''
    }</small></span><b class="${balance < 0 ? 'neg' : ''}">${money(balance)}</b></button><button type="button"
    class="ibtn acc-edit-btn" data-action="acct-edit" data-id="${account.id}" aria-label="Editar conta ${name}"
    title="Editar conta">${icon('pencil', 16)}</button></li>`;
}
function cardRow({ card, info }) {
  // Primeira fatura ainda em aberto; o ciclo atual do cartão pode já ser o do mês seguinte.
  const next = cardStatements(card).payable[0];
  const due = next?.dueDate || info.due;
  const dues = due ? `${due < today() ? 'Venceu' : 'Vence'} em ${shortDate(due)}` : 'Cartão de crédito';
  const used = card.limitCents ? Math.max(0, Math.min(100, Math.round((info.used / card.limitCents) * 100))) : 0;
  return h`<li class="area-sum-line"><button type="button" class="area-sum-row" data-action="fin-go" data-t="cartoes"
    data-id="${card.id}">${accountChip(card)}<span class="grow">${accountDisplayName(card)}<small>${dues}</small>${
      card.limitCents
        ? h`<span class="bar" role="img" aria-label="${used}% do limite usado"><span style="width:${used}%"></span></span>`
        : ''
    }</span><b>${money(next?.cents || 0)}</b>${icon('chevRight', 16)}</button></li>`;
}
// Resumo: os cartões logo abaixo do mês, cada um com o que está em aberto. Tocar abre a tela Cartões.
export function finCardsSummary() {
  const cards = S.finance.accounts.filter(isCredit).map((card) => ({ card, info: cardInfo(card) }));
  if (!cards.length) return '';
  const outstanding = cards.reduce((sum, { info }) => sum + info.used, 0);
  return h`<section class="card area-sum fin-cards-sum" aria-labelledby="fin-cards-title">
      <div class="fin-cards-sum-head"><h2 id="fin-cards-title">Cartões</h2><span class="small muted">${money(outstanding)} em aberto</span></div>
      <ul>${cards.map(cardRow)}</ul>
    </section>`;
}
// Aba Contas: o saldo de cada conta e o caminho para Cartões.
export function finContas() {
  const accounts = S.finance.accounts.filter((account) => !isCredit(account));
  const balance = netBalance();
  return h`<section class="card area-sum" aria-labelledby="fin-accounts-title">
      <h2 class="is-label" id="fin-accounts-title">Saldo em contas</h2>
      <b class="area-sum-total ${balance < 0 ? 'neg' : ''}">${money(balance)}</b>
      ${accounts.length ? h`<ul>${accounts.map(accountRow)}</ul>` : ''}
      <button type="button" class="area-sum-action" data-action="acct-new"><span>Nova conta</span>${icon('plus', 16)}</button>
      ${allAccounts().length ? h`<button type="button" class="area-sum-action" data-action="fin-import-open"><span>Trazer extrato do banco</span>${icon('upload', 16)}</button>` : ''}
    </section>${areaLinks('Cartões e empresa', [
      { text: 'Cartões', note: 'Faturas, limites e pagamentos', href: routePathFor(financePagePath('cartoes')) },
      ...(hasMei(allAccounts()) ? [meiLink()] : []),
    ])}${hasMei(allAccounts()) ? '' : finMeiEntry()}`;
}
// O MEI olha todas as contas, sem o filtro PF/PJ, para nunca sumir.
const allAccounts = () => S.finance.everyAccount || S.finance.accounts;
const hasMei = (accounts) => accounts.some((account) => Array.isArray(account.mei));
const meiLink = () => ({
  text: 'MEI',
  note: 'Faturamento, DAS e declaração anual',
  href: routePathFor(financePagePath('mei')),
});
// Atalho do MEI. Quem só marcou a conta como da empresa pode ligar o MEI por aqui.
export function finMeiEntry(accounts = allAccounts()) {
  if (hasMei(accounts)) return areaLinks('Empresa', [meiLink()]);
  const business = accounts.find((account) => account.pj === true);
  if (!business) return '';
  return h`<section class="card area-sum area-links" aria-label="Empresa"><button type="button" class="area-sum-row"
    data-action="acct-edit" data-id="${business.id}"><span class="grow">Acompanhar o MEI<small>Marque “MEI” na conta ${accountDisplayName(business)}</small></span>${icon('chevRight', 16)}</button></section>`;
}
export function finCartoes() {
  const cards = S.finance.accounts.filter(isCredit);
  const paymentAccounts = S.finance.accounts.filter((account) => !isCredit(account));
  const infos = cards.map((card) => cardInfo(card));
  const outstanding = infos.reduce((sum, info) => sum + info.used, 0);
  const future = infos.reduce((sum, info) => sum + info.futureCommittedCents, 0);
  return h`<div class="head fin-cards-head"><div><h2 class="is-label">Em aberto nos cartões</h2><b
      class="area-sum-total">${money(outstanding)}</b>${
        future > 0 ? h`<p class="small muted">Inclui ${money(future)} em parcelas futuras.</p>` : ''
      }</div>${
        cards.length
          ? h`<button
      class="btn sm" data-action="acct-new-card">${icon('plus', 16)}Novo cartão</button>`
          : ''
      }</div>
    ${
      cards.length
        ? h`<ul
      class="cards">${cards.map((card) => creditCardCard(card, paymentAccounts))}</ul>`
        : h`<section
      class="card">${areaEmpty(
        'Nenhum cartão cadastrado.',
        'Se quiser, acompanhe faturas, limites e vencimentos de forma manual.',
        h`<button
      type="button" class="btn primary"
      data-action="acct-new-card">${icon('plus', 16)}Cadastrar primeiro cartão</button>`,
        'card',
        'h3',
      )}</section>`
    }`;
}
