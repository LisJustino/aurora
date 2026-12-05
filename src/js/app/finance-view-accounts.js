import { h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { pk, shortDate, today } from '../utils/dates.js';
import { cardInvoice as calculateCardInvoice } from '../features/finance/calculations.js';
import { ACCOUNT_TYPES } from '../features/finance/accounts.js';
import { BANKS, OTHER_BANK, plural } from './core.js';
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
import { catChip, accountChip, finRow, finAccountPicker } from './finance-view-parts.js';

// Finanças: aba Contas e cartões
function invoiceStatusBadge(invoice, statements, todayIso) {
  if (!invoice.total) return h`<span class="badge">Sem compras</span>`;
  const pending = statements.payable.some((statement) => statement.month === invoice.month);
  if (!pending) return h`<span class="badge ok">Paga</span>`;
  if (invoice.dueDate && invoice.dueDate < todayIso) return h`<span class="badge bad">Vencida</span>`;
  if (invoice.dueDate && invoice.dueDate === todayIso) return h`<span class="badge warn">Vence hoje</span>`;
  if (invoice.month < statements.openMonth) return h`<span class="badge warn">Fechada</span>`;
  return h`<span class="badge ok">Aberta</span>`;
}
function creditCardCard(card, paymentAccounts) {
  const info = cardInfo(card),
    statements = cardStatements(card),
    percent = card.limitCents ? Math.min(100, Math.round((info.used / card.limitCents) * 100)) : 0;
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
  return h`<li class="cc"><div
    class="cc-top">${card.bank ? accountChip(card) : catChip({ c: '#7c8fd4', i: 'card' })}<span class="grow"><span
    class="ttl">${name}</span><span class="small muted">${
      bankName
        ? h`<span
    class="user-value">${bankName}</span> · `
        : ''
    }${card.closingDay ? 'Fecha dia ' + card.closingDay : ''}${card.dueDay ? ' · vence dia ' + card.dueDay : ''}</span>${cardDueLabel(statements.payable[0]?.dueDate)}</span><button
    class="ibtn" data-action="acct-edit" data-id="${card.id}"
    aria-label="Editar cartão ${name}${bankName ? ', ' + bankName : ''}">${icon('pencil', 18)}</button></div>
    ${
      statements.closed
        ? h`<p class="notice warn"><span>Fatura fechada a pagar: <b>${money(statements.closed.cents)}</b>${
            statements.closed.dueDate ? ` · vence ${shortDate(statements.closed.dueDate)}` : ''
          }</span></p>`
        : ''
    }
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
          <span class="small muted">Valor da fatura ${invoiceStatusBadge(invoice, statements, today())}</span>
          <b class="cc-v">${money(invoice.total)}</b>
        </div>
        ${
          card.limitCents
            ? h`<div class="cc-metric">
                <span class="small muted">Limite usado</span>
                <b>${money(info.used)}</b>
              </div>
              <div class="cc-metric">
                <span class="small muted">Disponível</span>
                <b class="fin-income">${money(info.avail)}</b>
              </div>`
            : ''
        }
      </div>
    </div>
    ${
      card.limitCents
        ? h`<div class="bar ${percent >= 100 ? 'over' : percent >= 80 ? 'near' : ''}" role="progressbar"
      aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100" aria-label="Limite usado do cartão ${name}"><span
      style="width:${percent}%"></span></div><p
      class="small muted">Limite total ${money(card.limitCents)} (${percent}% comprometido${info.used > invoice.total ? ', incluindo parcelas futuras' : ''})</p>`
        : ''
    }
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
        : h`<div class="card">${areaEmpty(
            'Nenhuma conta ainda.',
            'Você pode cadastrar uma conta e acompanhar os movimentos por aqui.',
            h`<button
          type="button" class="btn primary"
          data-action="acct-new">Criar primeira conta</button>`,
            'wallet',
            'h3',
          )}</div>`
    }`;
}
function finCartoes() {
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
  const statements = cards.map(cardStatements);
  const dueNow = statements.reduce((sum, item) => sum + (item.closed?.cents || 0), 0);
  const next = statements.reduce((sum, item) => sum + item.upcoming.reduce((total, s) => total + s.cents, 0), 0);
  return h`<div class="finance-accounts-overview" role="group" aria-label="Resumo de contas e cartões">
      <button type="button" class="card flat finance-account-summary-tile${active === 'contas' ? ' is-active' : ''}"
        data-action="fin-account-tab" data-t="contas">
        <span class="small muted">Saldo em contas</span>
        <b class="fh-v ${balance < 0 ? 'neg' : ''}">${money(balance)}</b>
        <small class="muted">${accounts.length} ${plural(accounts.length, 'conta ativa', 'contas ativas')} · sem cartões</small>
      </button>
      <button type="button" class="card flat finance-account-summary-tile${active === 'cartoes' ? ' is-active' : ''}"
        data-action="fin-account-tab" data-t="cartoes">
        <span class="small muted">A pagar agora nos cartões</span>
        <b class="fh-v">${money(dueNow)}</b>
        <small class="muted">${cards.length} ${plural(cards.length, 'cartão', 'cartões')} · próximas faturas ${money(next)}</small>
      </button>
    </div>
    ${finAccountPicker()}<div id="fin-account-panel" role="tabpanel"
    aria-labelledby="fin-account-tab-${active}">${active === 'cartoes' ? finCartoes() : finContas()}</div>`;
}
