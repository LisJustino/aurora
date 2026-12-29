// Onde está o dinheiro: contas, o que está guardado, a empresa e os cartões.
import { dateLabel } from '../../features/day/labels.js';
import { BANKS, bankOf, cardBankOf } from '../../features/finance/banks.js';
import { cardsOf, cardStatus, dueMonth, invoiceOf } from '../../features/finance/card.js';
import { monthTitle } from '../../features/finance/month.js';
import { meiAccounts } from '../../features/finance/mei.js';
import { accountGroups } from '../../features/finance/wallet.js';
import { periodNav } from '../../ui/controls.js';
import { amount, bankCard } from '../../ui/figures.js';
import { duo } from '../../ui/icons.js';
import { block, emptyState, list, listRow } from '../../ui/lists.js';
import { brl } from '../../utils/currency.js';
import { shiftMonth } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { hrefOf } from '../navigation.js';
import { financeHeader } from './finance-header.js';

const ICONS = { checking: 'bank2', savings: 'piggy-bank', investment: 'piggy-bank' };
const num = (cents) => h`<span class="num ${cents < 0 && 'bad'}">${brl(cents)}</span>`;
export const withQuery = (href, name, value) => `${href}${href.includes('?') ? '&' : '?'}${name}=${value}`;

/** @param {any} finance @param {any} card @param {string} today @param {string} [month] */
export function cardFace(finance, card, today, month) {
  const { ym } = cardStatus(finance, card, today);
  const invoice = invoiceOf(finance, card, month || dueMonth(finance, card, today));
  const isPaid = invoice.total > 0 && !invoice.remainingCents;
  const isClosed = invoice.closingDate && invoice.closingDate < today;
  return bankCard({
    bank: BANKS[cardBankOf(finance, card)],
    title: card.name,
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

  function cardWithMonths(card) {
    const { finance } = app.account;
    const due = dueMonth(finance, card, app.today);
    const month = months.get(card.id) || due;
    const show = (other) => ({ action: 'invoice-month', card: card.id, month: other });
    const href = withQuery(withQuery(hrefOf('fatura'), 'cartao', card.id), 'mes', month);
    return h`<div class="card-months"><a class="card-link" href="${href}" data-link
        aria-label="Abrir a fatura de ${card.name}, ${monthTitle(month, app.today)}">${cardFace(finance, card, app.today, month)}</a>
      <div role="group" aria-label="Mês da fatura de ${card.name}">${periodNav({
        title: monthTitle(month, app.today),
        previous: show(shiftMonth(month, -1)),
        next: show(shiftMonth(month, 1)),
        back: { title: 'Atual', data: show(due), isHere: month === due },
      })}</div></div>`;
  }

  const accountIcon = (account) => {
    const drawing = duo(account.pj ? 'briefcase' : ICONS[account.type] || 'bank2');
    const bank = BANKS[bankOf(account)];
    return bank
      ? h`<span class="bank-mark" style="--bank:${bank.color};--bank-ink:${bank.ink}">${drawing}</span>`
      : drawing;
  };

  const accountRow = ({ account, cents }) =>
    listRow({
      lead: accountIcon(account),
      title: account.name,
      trail: num(cents),
      href: withQuery(hrefOf('lancamentos'), 'conta', account.id),
    });

  const total = ({ everyday, saved, business }) => {
    const parts = [
      ['Disponível', everyday],
      ['Guardado', saved],
      ['Empresa', business],
    ].filter(([, { items }]) => items.length);
    return h`<div class="month-summary"><p class="amount-label">Nas contas hoje</p>${amount(
      everyday.cents + saved.cents + business.cents,
    )}${
      parts.length > 1 &&
      h`<dl class="balances">${parts.map(([title, { cents }]) => h`<div><dt>${title}</dt><dd>${num(cents)}</dd></div>`)}</dl>`
    }</div>`;
  };

  const group = (title, { items, cents }) =>
    items.length > 0 && block(title, list(items.map(accountRow)), items.length > 1 && num(cents));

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
      const { everyday, saved, business } = groups;
      const cards = cardsOf(finance);
      return h`${header}<div class="answer-columns"><div>${total(groups)}${
        cards.length > 0 && block(cards.length > 1 ? 'Cartões' : 'Cartão', cards.map(cardWithMonths))
      }</div><div>${group('Disponível', everyday)}${group('Guardado', saved)}${group('Empresa', business)}${list([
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
