// Pagar a fatura: tudo, uma parte ou parcelado com o banco.
import { MOST_INSTALLMENTS, owedCents, payInvoice, splitInvoice } from '../../features/finance/card.js';
import { everydayAccounts, usualAccount } from '../../features/finance/entry.js';
import { segmented } from '../../ui/controls.js';
import { brl } from '../../utils/currency.js';
import { isDay } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';
import { openAccountSheet } from './account.js';
import { accountSelect, amountInput, draftInputs, labeledAmount, sheetFoot, textField } from './form.js';

/** @param {import('../app.js').App} app @param {string} cardId @param {number} invoiceCents */
export function openPaySheet(app, cardId, invoiceCents) {
  const { finance } = app.account;
  const card = finance.accounts.find(({ id }) => id === cardId);
  const accounts = everydayAccounts(finance);
  const owed = owedCents(finance, card, app.today);
  const draft = {
    mode: 'once',
    cents: Math.min(owed, invoiceCents || owed),
    fromId: card.linkedAccountId || usualAccount(finance, 'tr'),
    times: 2,
    installmentCents: 0,
    firstDay: app.today,
  };
  let problem = '';

  function findProblem() {
    if (!draft.cents) return 'Falta o valor.';
    if (draft.cents > owed) return `Em aberto há ${brl(owed)}.`;
    if (draft.mode === 'once') return '';
    if (draft.times < 2 || draft.times > MOST_INSTALLMENTS) return `As parcelas vão de 2 a ${MOST_INSTALLMENTS}.`;
    if (!draft.installmentCents) return 'Falta o valor de cada parcela.';
    if (draft.installmentCents * draft.times < draft.cents) return 'As parcelas somam menos que o valor da fatura.';
    return isDay(draft.firstDay) ? '' : 'Falta o dia da primeira parcela.';
  }

  const sheet = app.openSheet({
    draw() {
      if (!accounts.length)
        return h`${sheetHead(card.name, 'muted')}<h2 id="sheet-title">Pagar fatura</h2>
          <p class="muted">Crie a conta de onde sai o pagamento.</p>
          <div class="actions"><button class="btn btn-primary" type="button" data-action="new-account">Nova conta</button></div>`;
      return h`${sheetHead(card.name, 'muted')}<h2 id="sheet-title">Pagar fatura</h2>${segmented('Como', [
        { title: 'De uma vez', selected: draft.mode === 'once', data: { action: 'set', name: 'mode', value: 'once' } },
        { title: 'Parcelar', selected: draft.mode === 'split', data: { action: 'set', name: 'mode', value: 'split' } },
      ])}${amountInput('cents', 'Valor', draft.cents, false)}
      <p class="form-text">${
        draft.mode === 'once'
          ? 'Pode ser só uma parte. O resto continua na fatura.'
          : 'Preencha como o banco mostra. A diferença entra como juros.'
      }</p>${
        draft.mode === 'split' &&
        h`<div class="field-pair">${textField('times', 'Parcelas', draft.times || '', { inputmode: 'numeric', maxlength: 2 })}
          ${textField('firstDay', 'Primeira parcela', draft.firstDay, { type: 'date' })}</div>
          ${labeledAmount('installmentCents', 'Valor de cada uma', draft.installmentCents)}`
      }${accountSelect('Sai de', accounts, draft.fromId, 'fromId')}${sheetFoot(
        problem,
        draft.mode === 'once' ? 'Pagar' : 'Programar parcelas',
      )}`;
    },
    actions: {
      set({ name, value }) {
        draft[name] = value;
        problem = '';
        sheet.redraw();
      },
      'new-account': () => sheet.close().then(() => openAccountSheet(app)),
      async save() {
        problem = findProblem();
        if (problem) return sheet.redraw();
        await sheet.close();
        const apply = draft.mode === 'once' ? payInvoice : splitInvoice;
        const undo = app.change((account) => apply(account, { ...draft, cardId }, app.context()));
        app.draw();
        app.say(draft.mode === 'once' ? 'Pagamento registrado' : 'Parcelas programadas', undo);
      },
    },
    inputs: draftInputs(draft, { money: ['cents', 'installmentCents'], number: ['times'] }),
    changes: {
      firstDay({ value }) {
        draft.firstDay = value;
      },
    },
  });
}
