// A fatura de um cartão, mês a mês, e o limite.
import { cardsOf, cardStatus, dueMonth, invoiceOf, laterInvoices, owedCents } from '../../features/finance/card.js';
import { monthTitle } from '../../features/finance/month.js';
import { backLink, periodNav } from '../../ui/controls.js';
import { shareBar } from '../../ui/figures.js';
import { block, emptyState, list } from '../../ui/lists.js';
import { brl } from '../../utils/currency.js';
import { MESES, shiftMonth } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { hrefOf } from '../navigation.js';
import { cardFace } from './accounts.js';
import { entryRow } from './entries.js';

const num = (cents) => h`<span class="num">${brl(cents)}</span>`;
const swatch = (tone, text) => h`<span><i class="swatch" style="--tone:var(--sun-${tone})"></i>${text}</span>`;

/** @param {import('../app.js').App} app */
export function invoiceScreen(app) {
  let month = '';
  const cardOf = ({ finance }) => {
    const id = new URLSearchParams(window.location.search).get('cartao');
    return cardsOf(finance).find((card) => card.id === id) || cardsOf(finance)[0];
  };

  /** O mês que as setas escolheram. Sem ele, o do endereço, e depois a fatura que vence primeiro. */
  const shownMonth = (card) => {
    const asked = new URLSearchParams(window.location.search).get('mes') || '';
    return month || (/^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? asked : dueMonth(app.account.finance, card, app.today));
  };

  function limit(finance, card, later) {
    if (!card.limitCents) return '';
    const { used, avail, currentDueCents } = cardStatus(finance, card, app.today);
    const ahead = used - currentDueCents;
    return block(
      'Limite',
      h`${shareBar('Quanto do limite está usado', [
        { value: currentDueCents, tone: 0 },
        { value: ahead, tone: 3 },
        { value: avail, tone: null },
      ])}<div class="legend card-legend">${currentDueCents > 0 && swatch(0, h`Até agora ${num(currentDueCents)}`)}${
        ahead > 0 && swatch(3, h`Próximas ${num(ahead)}`)
      }${swatch('off', h`Livre ${num(avail)}`)}</div>${
        used > card.limitCents && h`<p class="bad">Passou ${num(used - card.limitCents)} do limite.</p>`
      }`,
      num(card.limitCents),
    );
  }

  function ahead(later) {
    const most = Math.max(...later.map(({ cents }) => cents), 1);
    return (
      later.length > 0 &&
      block(
        'O que já vem depois',
        later.map(
          ({ month: other, cents }) =>
            h`<div class="bar-row"><small>${MESES[Number(other.slice(5)) - 1]}</small><i
              style="--share:${Math.max(4, Math.round((cents / most) * 100))}%"></i>${num(cents)}</div>`,
        ),
      )
    );
  }

  return {
    onShow() {
      month = '';
    },
    onOpen() {
      month = '';
    },
    dock: () => ({ accountId: cardOf(app.account)?.id }),
    draw() {
      const { finance } = app.account;
      const card = cardOf(app.account);
      const back = backLink({ title: 'Contas', href: hrefOf('contas') });
      if (!card)
        return h`${back}${emptyState({
          icon: 'credit-card',
          title: 'Nenhum cartão ainda',
          text: 'Crie um cartão para ver a fatura aqui.',
          actions: h`<button class="btn btn-primary" type="button" data-action="new-card">Novo cartão</button>`,
        })}`;
      const { ym } = cardStatus(finance, card, app.today);
      const shown = shownMonth(card);
      const invoice = invoiceOf(finance, card, shown);
      const later = laterInvoices(finance, card, app.today);
      const owed = owedCents(finance, card, app.today);
      return h`${back}<div class="page-title"><h1 tabindex="-1">Fatura</h1>${periodNav({
        title: monthTitle(shown, app.today),
        previous: { action: 'month', month: shiftMonth(shown, -1) },
        next: { action: 'month', month: shiftMonth(shown, 1) },
        back: { title: 'Atual', data: { action: 'month', month: ym }, isHere: shown === ym },
      })}</div><div class="answer-columns invoice"><div>${cardFace(finance, card, app.today, shown)}
        <div class="actions">${
          owed > 0 &&
          h`<button class="btn btn-primary btn-lg" type="button" data-action="pay">Pagar fatura</button>
            <button class="btn btn-light btn-lg" type="button" data-action="simulate">Simular parcelas</button>`
        }<button class="btn btn-light btn-lg" type="button" data-action="edit-card">Editar</button></div>
        ${
          invoice.paidCents > 0 &&
          invoice.remainingCents > 0 &&
          h`<p class="muted">Pago ${num(invoice.paidCents)} de ${num(invoice.total)}.</p>`
        }${limit(finance, card, later)}${ahead(later)}</div>
        ${block(
          'Compras',
          invoice.purchases.length
            ? list(invoice.purchases.map((entry) => entryRow(finance, entry, app.today)))
            : h`<p class="block-empty">Nenhuma compra nesta fatura.</p>`,
          invoice.purchases.length > 0 && num(invoice.total),
        )}</div>`;
    },
    actions: {
      month({ month: next }) {
        month = next;
        app.draw();
      },
      pay() {
        const card = cardOf(app.account);
        const { finance } = app.account;
        const invoice = invoiceOf(finance, card, shownMonth(card));
        // Continua na fatura paga: sem isso a tela pularia para a próxima.
        month = invoice.month;
        app.money.pay(card.id, invoice.remainingCents);
      },
      simulate: () =>
        app.money.simulate('invoice', { invoiceCents: owedCents(app.account.finance, cardOf(app.account), app.today) }),
      'edit-card': () => app.money.account({ id: cardOf(app.account).id }),
      'new-card': () => app.money.account({ type: 'credit' }),
    },
  };
}
