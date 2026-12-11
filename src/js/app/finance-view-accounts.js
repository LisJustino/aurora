import { teachingEmptyState } from '../utils/empty-state.js';
import { FIRST_ACCOUNT_EMPTY } from '../features/finance/first-account.js';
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
  cardDueLabel,
} from './finance-view-base.js';
import { accountChip, finRow, finAccountPicker } from './finance-view-parts.js';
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
        ${
          card.limitCents
            ? h`<div class="cc-metric">
                <span class="small muted">Limite usado</span>
                <b>${money(info.used)}</b>
              </div>
              <div class="cc-metric">
                <span class="small muted">${info.overLimitCents > 0 ? 'Acima do limite' : 'Disponível'}</span>
                <b class="${info.overLimitCents > 0 ? 'neg' : 'fin-income'}">${money(info.overLimitCents > 0 ? info.overLimitCents : info.avail)}</b>
              </div>`
            : ''
        }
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
            <div class="cc-limit-breakdown small muted">
              <span>Limite total ${money(card.limitCents)} (${percent}%${info.overLimitCents > 0 ? h` · <b class="m-bad">ultrapassado em ${money(info.overLimitCents)}</b>` : ' comprometido'})</span>
              ${
                info.futureCommittedCents > 0
                  ? h`<span class="cc-limit-split"><i class="cc-limit-dot cc-limit-dot--current" aria-hidden="true"></i>Ciclo atual ${money(info.currentDueCents)} <i class="cc-limit-dot cc-limit-dot--future" aria-hidden="true"></i>Parcelas futuras ${money(info.futureCommittedCents)} (${info.futureCount} ${plural(info.futureCount, 'parcela', 'parcelas')})</span>`
                  : ''
              }
            </div>
          </div>`
        : info.futureCommittedCents > 0
          ? h`<p class="small muted">Em aberto: ${money(info.used)} (${money(info.currentDueCents)} até este ciclo · ${money(info.futureCommittedCents)} em ${info.futureCount} ${plural(info.futureCount, 'parcela futura', 'parcelas futuras')}).</p>`
          : ''
    }
    ${cardBestDay(card)}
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
    <div class="row cc-actions"><button type="button" class="btn sm primary" data-action="tx-new-card"
      data-id="${card.id}">${icon('plus', 15)}Nova compra</button><button type="button" class="btn sm"
      data-action="pay-inv" data-id="${card.id}" ${info.used > 0 && paymentAccounts.length ? '' : raw('disabled')}>Pagar fatura</button></div></li>`;
}
function finContas() {
  const F = S.finance,
    accs = F.accounts.filter((a) => !isCredit(a));
  return h`<div class="head"><div><h2>Contas</h2><p class="small muted">Toque em uma conta para ver o extrato filtrado.</p></div><button class="btn sm"
      data-action="acct-new">${icon('plus', 16)}Nova conta</button></div>
    ${
      accs.length
        ? h`<ul class="cards">${accs.map((a) => {
            const balance = accBalance(a),
              bankName =
                a.bank === OTHER_BANK
                  ? 'outro banco / não listado'
                  : Object.hasOwn(BANKS, a.bank)
                    ? BANKS[a.bank].name
                    : a.bank,
              name = accountDisplayName(a);
            return h`<li class="acc-row"><button type="button" class="acc" data-action="acct-statement" data-id="${a.id}"
              aria-label="Ver extrato da conta ${name}${bankName ? ', ' + bankName : ''}, ${balance < 0 ? 'saldo negativo de ' + brl(Math.abs(balance)) : 'saldo ' + brl(balance)}">${accountChip(a)}<span
              class="grow"><span class="ttl">${name}</span><span
              class="small muted">${ACCOUNT_TYPES[a.type] || a.type}${
                bankName
                  ? h` · <span
              class="user-value">${bankName}</span>`
                  : ''
              } · ver extrato</span></span><b
              class="${balance < 0 ? 'neg' : ''}">${money(balance)}</b></button><button type="button"
              class="ibtn acc-edit-btn" data-action="acct-edit" data-id="${a.id}"
              aria-label="Editar conta ${name}" title="Editar conta">${icon('pencil', 16)}</button></li>`;
          })}</ul>`
        : h`<div class="card">${teachingEmptyState(FIRST_ACCOUNT_EMPTY)}</div>`
    }`;
}
export function finCartoes() {
  const cards = S.finance.accounts.filter(isCredit);
  const paymentAccounts = S.finance.accounts.filter((account) => !isCredit(account));
  return h`<div class="head"><div><h2>Cartões de crédito</h2><p
      class="small muted">Faturas, limites e pagamentos registrados manualmente.</p></div>${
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
export function finContasCartoes() {
  const active = ui.finAccountTab === 'cartoes' ? 'cartoes' : 'contas';
  const accounts = S.finance.accounts.filter((account) => !isCredit(account));
  const cards = S.finance.accounts.filter(isCredit);
  const balance = netBalance();
  const cardSummaries = cards.map((card) => cardInfo(card));
  const outstanding = cardSummaries.reduce((sum, item) => sum + item.used, 0);
  const futureOutstanding = cardSummaries.reduce((sum, item) => sum + item.futureCommittedCents, 0);
  return h`<div class="finance-accounts-overview" role="group" aria-label="Resumo de contas e cartões">
      <button type="button" class="card flat finance-account-summary-tile${active === 'contas' ? ' is-active' : ''}"
        data-action="fin-account-tab" data-t="contas">
        <span class="small muted">Saldo em contas</span>
        <b class="fh-v ${balance < 0 ? 'neg' : ''}">${money(balance)}</b>
        <small class="muted">${accounts.length} ${plural(accounts.length, 'conta ativa', 'contas ativas')} · sem cartões</small>
      </button>
      <button type="button" class="card flat finance-account-summary-tile${active === 'cartoes' ? ' is-active' : ''}"
        data-action="fin-account-tab" data-t="cartoes">
        <span class="small muted">Em aberto nos cartões</span>
        <b class="fh-v">${money(outstanding)}</b>
        <small class="muted">${cards.length} ${plural(cards.length, 'cartão', 'cartões')}${futureOutstanding > 0 ? h` · inclui ${money(futureOutstanding)} em parcelas futuras` : ' · fora do saldo em contas'}</small>
      </button>
    </div>
    ${finAccountPicker()}<div id="fin-account-panel" role="tabpanel"
    aria-labelledby="fin-account-tab-${active}">${active === 'cartoes' ? finCartoes() : finContas()}</div>`;
}
