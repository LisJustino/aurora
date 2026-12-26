// Onde está o dinheiro: contas, o que está guardado, a empresa e os cartões.
import { dateLabel } from '../../features/day/labels.js';
import { BANKS, bankOf, cardBankOf } from '../../features/finance/banks.js';
import { cardsOf, cardStatus, dueMonth, invoiceOf } from '../../features/finance/card.js';
import { accountGroups } from '../../features/finance/wallet.js';
import { bankCard } from '../../ui/figures.js';
import { duo } from '../../ui/icons.js';
import { block, emptyState, list, listRow } from '../../ui/lists.js';
import { brl } from '../../utils/currency.js';
import { h, raw } from '../../utils/dom.js';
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

  const group = (title, { items, cents }) =>
    items.length > 0 && block(title, list(items.map(accountRow)), items.length > 1 && num(cents));

  return {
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
      const { everyday, saved, business } = accountGroups(finance);
      const cards = cardsOf(finance);
      return h`${header}<div class="two-columns"><div>${group('Disponível', everyday)}${group('Guardado', saved)}${group(
        'Empresa',
        business,
      )}</div><div>${
        cards.length > 0 &&
        block(
          cards.length > 1 ? 'Cartões' : 'Cartão',
          cards.map(
            (card) =>
              h`<a class="card-link" href="${withQuery(hrefOf('fatura'), 'cartao', card.id)}" data-link
                aria-label="Abrir a fatura de ${card.name}"${raw('')}>${cardFace(finance, card, app.today)}</a>`,
          ),
        )
      }${list([
        listRow({ lead: duo('credit-card'), title: 'Nova conta ou cartão', data: { action: 'new-account' } }),
        listRow({ lead: duo('file-earmark-arrow-down'), title: 'Trazer extrato do banco', href: hrefOf('extrato') }),
      ])}</div></div>`;
    },
    actions: {
      'new-account': () => app.money.account({}),
      'new-card': () => app.money.account({ type: 'credit' }),
    },
  };
}
