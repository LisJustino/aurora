// O que dá para mudar numa conta ou entrada marcada: o valor. Nome, dia e apagar são de `item.js`.
import {
  ENTRY_NAME_LENGTH,
  removeEntry,
  renameEntry,
  setEntryAmount,
  setEntryImportant,
} from '../../features/finance/edit-entry.js';
import { option, selectRow } from '../../ui/controls.js';
import { brl, formatMoneyInput, parseMoney } from '../../utils/currency.js';
import { h } from '../../utils/dom.js';
import { openEntrySheet } from './entry.js';

const amountField = (cents) => h`<label class="amount-field is-small"><span>R$</span><input name="amount"
  inputmode="numeric" autocomplete="off" enterkeyhint="done" aria-label="Valor" placeholder="0,00"
  value="${formatMoneyInput(cents)}"></label>`;

const codeOf = ({ account }, tx) => tx.recId && account.finance.recurring.find(({ id }) => id === tx.recId)?.payCode;

const PRIORITIES = ['Normal', 'Importante'];

/** @type {import('./item.js').Editor} */
export const moneyEditor = {
  nameLength: ENTRY_NAME_LENGTH,
  canLoseDate: false,
  find: (account, id) => account.finance.tx.find((tx) => tx.id === id),
  rename: renameEntry,
  setDay(_account, tx, day) {
    tx.date = day;
  },
  remove: (account, tx, { now }) => removeEntry(account, tx, now),
  note: (item, tx) =>
    tx.recId &&
    `Repete todo mês. O que mudar aqui vale só para ${item.kind === 'income' ? 'esta entrada' : 'esta conta'}.`,

  rows: (app, item, tx, row) => [
    row('amount', {
      title: 'Valor',
      icon: 'cash-coin',
      value: brl(item.cents),
      content: () => amountField(item.cents),
    }),
    ...(item.kind === 'bill'
      ? [
          row('priority', {
            title: 'Prioridade',
            icon: 'flag',
            value: PRIORITIES[item.priority],
            content: () =>
              h`${selectRow({
                label: 'Prioridade',
                hideLabel: true,
                selected: item.priority,
                options: PRIORITIES.map((title, value) => [value, title]),
                pick: 'priority',
              })}${tx.recId && h`<p class="form-text">Vale também para os próximos meses.</p>`}`,
          }),
        ]
      : []),
    ...(codeOf(app, tx)
      ? [option({ title: 'Copiar o código', icon: 'cash-coin', data: { action: 'copy-code' } })]
      : []),
    option({ title: 'Mudar conta e categoria', icon: 'pencil', data: { action: 'edit-entry' } }),
  ],

  actions: (app, { id, choose }) => ({
    priority: ({ value }) => choose((account, tx) => setEntryImportant(account, tx, value === '1')),
    'edit-entry': () => openEntrySheet(app, { id }),
    'copy-code'() {
      const tx = app.account.finance.tx.find((other) => other.id === id);
      app.money.copyCode(tx.recId);
    },
  }),

  inputs: {
    amount(input) {
      input.value = formatMoneyInput(input.value);
    },
  },

  changes: (_app, { edit }) => ({
    amount: ({ value }) => edit((_account, tx) => setEntryAmount(tx, parseMoney(value))),
  }),
};
