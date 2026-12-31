// Onde está o dinheiro: contas, o que está guardado, a empresa e os cartões.
import { dateLabel } from '../../features/day/labels.js';
import { BANKS, bankOf, cardBankOf, unsaidBank } from '../../features/finance/banks.js';
import { cardsOf, cardStatus, dueMonth, invoiceOf } from '../../features/finance/card.js';
import { monthTitle } from '../../features/finance/month.js';
import { meiAccounts } from '../../features/finance/mei.js';
import { accountGroups, moveAccount } from '../../features/finance/wallet.js';
import { bankLogo } from '../../ui/bank-logo.js';
import { periodNav } from '../../ui/controls.js';
import { amount, bankCard } from '../../ui/figures.js';
import { duo, icon } from '../../ui/icons.js';
import { emptyState, list, listRow } from '../../ui/lists.js';
import { brl } from '../../utils/currency.js';
import { shiftMonth } from '../../utils/dates.js';
import { $, h } from '../../utils/dom.js';
import { reorder } from '../reorder.js';
import { hrefOf } from '../navigation.js';
import { financeHeader } from './finance-header.js';

const ICONS = { checking: 'bank2', savings: 'piggy-bank', investment: 'piggy-bank' };
const HUES = { everyday: 'blue', saved: 'green', business: 'purple' };
const GROUPS = { everyday: 'Disponível', saved: 'Reserva', business: 'Empresa' };
const num = (cents) => h`<span class="num ${cents < 0 && 'bad'}">${brl(cents)}</span>`;
export const withQuery = (href, name, value) => `${href}${href.includes('?') ? '&' : '?'}${name}=${value}`;

/** @param {any} finance @param {any} card @param {string} today @param {string} [month] @param {boolean} [isShort] sem o nome */
export function cardFace(finance, card, today, month, isShort = false) {
  const { ym } = cardStatus(finance, card, today);
  const invoice = invoiceOf(finance, card, month || dueMonth(finance, card, today));
  const isPaid = invoice.total > 0 && !invoice.remainingCents;
  const isClosed = invoice.closingDate && invoice.closingDate < today;
  const bank = cardBankOf(finance, card);
  return bankCard({
    bank: BANKS[bank],
    logo: bankLogo(bank, unsaidBank(card, bank)),
    title: isShort ? '' : card.name,
    label: isPaid
      ? 'Fatura paga'
      : isClosed
        ? 'Fatura fechada'
        : invoice.month > ym
          ? 'Já lançado'
          : 'Fatura até agora',
    cents: isPaid ? invoice.total : invoice.remainingCents,
    note: invoice.dueDate ? `vence em ${dateLabel(invoice.dueDate)}` : '',
  });
}

/** @param {import('../app.js').App} app */
export function accountsScreen(app) {
  /** A fatura que cada cartão mostra. Sem escolha, a que vence primeiro. @type {Map<string, string>} */
  const months = new Map();

  // Cada seção é uma lista própria, então a alça só move a conta dentro do seu tipo.
  reorder($('#page'), {
    scrollsPage: true,
    onMove: (id, to) => {
      app.change((draft) => moveAccount(draft, id, to));
      app.draw();
    },
  });

  function cardWithMonths(card) {
    const { finance } = app.account;
    const due = dueMonth(finance, card, app.today);
    const month = months.get(card.id) || due;
    const show = (other) => ({ action: 'invoice-month', card: card.id, month: other });
    const href = withQuery(withQuery(hrefOf('fatura'), 'cartao', card.id), 'mes', month);
    const bank = cardBankOf(finance, card);
    const thisMonth = app.today.slice(0, 7);
    // Perto de hoje o ano sobra: o cartão já diz quando a fatura vence.
    const isNear = month > shiftMonth(thisMonth, -6) && month < shiftMonth(thisMonth, 6);
    const nav = periodNav({
      title: monthTitle(month, isNear ? month : app.today),
      previous: show(shiftMonth(month, -1)),
      next: show(shiftMonth(month, 1)),
      back: { title: 'Atual', data: show(due), isHere: month === due },
    });
    return h`<section class="block card-months"><h2><b class="card-name">${bankLogo(bank, unsaidBank(card, bank))}${card.name}</b><span role="group" aria-label="Mês da fatura de ${card.name}">${nav}</span></h2>
      <a class="card-link" href="${href}" data-link>${cardFace(finance, card, app.today, month, true)}<span class="visually-hidden">Abrir a fatura</span></a></section>`;
  }

  const accountIcon = (account, kind) => {
    const bank = bankOf(account);
    return bank
      ? bankLogo(bank, unsaidBank(account, bank))
      : h`<span class="bank-mark" style="--hue:var(--c-${HUES[kind]})">${duo(account.pj ? 'briefcase' : ICONS[account.type] || 'bank2')}</span>`;
  };

  const accountRow =
    (kind) =>
    ({ account, cents }) =>
      h`<li class="list-row is-compact" data-item="${account.id}"><a class="account-open" href="${withQuery(
        hrefOf('lancamentos'),
        'conta',
        account.id,
      )}" data-link>${accountIcon(account, kind)}<span><b>${account.name}</b></span>${num(
        cents,
      )}</a><button class="icon-button is-quiet grip" type="button" data-grip aria-label="Mover ${
        account.name
      }. Use as setas para cima e para baixo">${icon('grip-vertical')}</button></li>`;

  /** O total e, quando alguma parte junta mais de uma conta, quanto há em cada parte. */
  function total(groups) {
    const parts = Object.keys(GROUPS).filter((kind) => groups[kind].items.length);
    const hasSums = parts.length > 1 && parts.some((kind) => groups[kind].items.length > 1);
    return h`<div class="month-summary"><p class="amount-label">Nas contas hoje</p>${amount(
      parts.reduce((sum, kind) => sum + groups[kind].cents, 0),
    )}${
      hasSums &&
      h`<dl class="balances">${parts.map((kind) => h`<div><dt>${GROUPS[kind]}</dt><dd>${num(groups[kind].cents)}</dd></div>`)}</dl>`
    }</div>`;
  }

  /** Uma seção por tipo de conta, cada uma com o próprio título. */
  const wallet = (groups) => {
    const sections = Object.keys(GROUPS).filter((kind) => groups[kind].items.length > 0);
    return (
      sections.length > 0 &&
      h`<section class="block"><h2>Contas</h2>${sections.map(
        (kind) => h`<h3 class="group-title">${GROUPS[kind]}</h3>${list(groups[kind].items.map(accountRow(kind)))}`,
      )}</section>`
    );
  };

  return {
    onOpen: () => months.clear(),
    dock: () => ({}),
    draw() {
      const { finance } = app.account;
      const header = financeHeader('contas', { finance, prefs: app.account.settings.prefs });
      if (!finance.accounts.length)
        return h`${header}${emptyState({
          icon: 'credit-card',
          title: 'Onde fica o seu dinheiro?',
          text: 'Comece pela conta que você mais usa. Só o nome e quanto tem nela.',
          actions: h`<button class="btn btn-primary" type="button" data-action="new-account">Nova conta</button>
            <button class="btn btn-light" type="button" data-action="new-card">Novo cartão</button>`,
        })}`;
      const groups = accountGroups(finance);
      const cards = cardsOf(finance);
      return h`${header}<div class="answer-columns"><div>${total(groups)}${wallet(groups)}</div><div>${
        cards.length > 0 && h`<div class="card-grid">${cards.map(cardWithMonths)}</div>`
      }${list([
        listRow({ lead: duo('credit-card'), title: 'Nova conta ou cartão', data: { action: 'new-account' } }),
        listRow({ lead: duo('file-earmark-arrow-down'), title: 'Trazer extrato do banco', href: hrefOf('extrato') }),
        !meiAccounts(finance).length &&
          listRow({ lead: duo('briefcase'), title: 'Sou MEI', note: 'Teto, DAS e declaração', href: hrefOf('mei') }),
      ])}</div></div>`;
    },
    actions: {
      'invoice-month'({ card, month }) {
        months.set(card, month);
        app.draw();
      },
      'new-account': () => app.money.account({}),
      'new-card': () => app.money.account({ type: 'credit' }),
    },
  };
}
