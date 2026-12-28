// Criar e mudar uma conta ou um cartão.
import { relativeDay } from '../../features/day/labels.js';
import { addWithAccount } from '../../features/day/write.js';
import { BANKS, bankOf } from '../../features/finance/banks.js';
import { accountBalance } from '../../features/finance/calculations.js';
import { everydayAccounts } from '../../features/finance/entry.js';
import { accountInUse, entriesOf, NAME_LENGTH, removeAccount, saveAccount } from '../../features/finance/wallet.js';
import { option, segmented, selectRow, switchRow } from '../../ui/controls.js';
import { brl } from '../../utils/currency.js';
import { h } from '../../utils/dom.js';
import { askInSheet, sheetHead } from '../sheet.js';
import { accountSelect, draftInputs, labeledAmount, sheetFoot, textField } from './form.js';

const TYPES = [
  ['checking', 'Conta'],
  ['savings', 'Guardado'],
  ['credit', 'Cartão'],
];
const EXAMPLES = {
  checking: 'Ex.: Nubank',
  savings: 'Ex.: reserva',
  investment: 'Ex.: Tesouro',
  credit: 'Ex.: Nubank',
};

/** @param {import('../../features/day/write.js').DayEntry} entry */
const entryQuestion = ({ kind, happened }) =>
  kind === 'income' ? 'Onde vai entrar?' : happened ? 'De onde saiu?' : 'De onde vai sair?';

/**
 * @param {import('../app.js').App} app
 * @param {{ id?: string, type?: string, entry?: import('../../features/day/write.js').DayEntry,
 *   onSaved?: (entryId: string, undo: () => void) => void }} [options] sem `id`, cria. `entry` é o dinheiro escrito
 *   antes de existir uma conta: a folha pede só o essencial, guarda os dois juntos e avisa por `onSaved`
 */
export function openAccountSheet(app, { id = '', type = 'checking', entry, onSaved } = {}) {
  const { finance } = app.account;
  const saved = finance.accounts.find((account) => account.id === id);
  const draft = {
    name: saved?.name || '',
    type: saved?.type || type,
    cents: saved ? Math.abs(accountBalance(saved, finance.tx)) : 0,
    isNegative: Boolean(saved) && saved.type !== 'credit' && accountBalance(saved, finance.tx) < 0,
    limitCents: saved?.limitCents || 0,
    closingDay: saved?.closingDay || 0,
    dueDay: saved?.dueDay || 0,
    linkedAccountId: saved?.linkedAccountId || '',
    bank: saved?.bank || '',
    business: saved?.pj === true,
    mei: Array.isArray(saved?.mei),
  };
  let problem = '';

  const dayField = (name, label) =>
    textField(name, label, draft[name] || '', { inputmode: 'numeric', maxlength: 2, placeholder: 'Dia' });

  function findProblem() {
    if (!draft.name.trim()) return 'Falta o nome.';
    if (draft.closingDay > 31 || draft.dueDay > 31) return 'O dia vai de 1 a 31.';
    return '';
  }

  async function remove() {
    const reason = accountInUse(app.account, id);
    if (reason) return app.say(reason);
    const count = entriesOf(app.account, id);
    await sheet.close();
    const answer = await askInSheet({
      label: 'Apagar',
      title: `Apagar ${saved.name}?`,
      text: count
        ? `Os ${count} lançamentos dela vão juntos para a lixeira, por 30 dias.`
        : 'Ela fica na lixeira por 30 dias.',
      options: [
        { value: '', title: 'Ficar com ela', kind: 'primary' },
        { value: 'remove', title: 'Apagar' },
      ],
    });
    if (answer !== 'remove') return;
    const undo = app.change((account) => removeAccount(account, id, app.context().now));
    if (window.location.search.includes(id)) app.openScreen('contas');
    app.draw();
    app.say('Foi para a lixeira', undo);
  }

  const sheet = app.openSheet({
    draw() {
      const isCard = draft.type === 'credit';
      const title = saved ? saved.name : isCard ? 'Novo cartão' : 'Nova conta';
      const choice = draft.type === 'investment' ? 'savings' : draft.type;
      const about = entry && [entry.title, brl(entry.cents), relativeDay(entry.day, app.today)].join(', ');
      return h`${sheetHead(about || 'Contas', 'muted')}<h2 id="sheet-title">${entry ? entryQuestion(entry) : title}</h2>${
        !saved &&
        !entry &&
        segmented(
          'Tipo',
          TYPES.map(([value, name]) => ({
            title: name,
            selected: choice === value,
            data: { action: 'set', name: 'type', value },
          })),
        )
      }${textField('name', 'Nome', draft.name, { maxlength: NAME_LENGTH.account, placeholder: EXAMPLES[draft.type] })}
      ${selectRow({
        label: 'Banco',
        selected: bankOf(draft),
        options: [['', 'Outro'], ...Object.entries(BANKS).map(([value, { name }]) => [value, name])],
        pick: 'set',
        data: { name: 'bank' },
        lead: h`<span class="swatch" style="--tone:${BANKS[bankOf(draft)]?.color || 'var(--sun-2)'}"></span>`,
      })}
      ${labeledAmount('cents', isCard ? 'Quanto já deve nele' : 'Quanto tem agora', draft.cents)}${
        isCard
          ? h`${labeledAmount('limitCents', 'Limite', draft.limitCents)}
            <div class="field-pair">${dayField('closingDay', 'Fecha no dia')}${dayField('dueDay', 'Vence no dia')}</div>
            ${
              everydayAccounts(finance).length > 0 &&
              accountSelect('A fatura sai de', everydayAccounts(finance), draft.linkedAccountId, 'linkedAccountId')
            }`
          : !entry &&
            h`${switchRow({
              title: 'Saldo negativo',
              note: 'A conta está no vermelho',
              icon: 'exclamation-circle',
              checked: draft.isNegative,
              data: { action: 'toggle-option', name: 'isNegative' },
            })}${
              choice === 'savings' &&
              switchRow({
                title: 'É investimento',
                note: 'O aurora guarda o saldo de cada mês',
                icon: 'piggy-bank',
                checked: draft.type === 'investment',
                data: { action: 'investment' },
              })
            }`
      }${
        !entry &&
        switchRow({
          title: 'É da empresa',
          note: 'Separa do que é pessoal',
          icon: 'briefcase',
          checked: draft.business,
          data: { action: 'toggle-option', name: 'business' },
        })
      }${
        draft.business &&
        !isCard &&
        switchRow({
          title: 'Sou MEI',
          note: 'Mostra faturamento, DAS e declaração',
          icon: 'file-earmark-text',
          checked: draft.mei,
          nested: true,
          data: { action: 'toggle-option', name: 'mei' },
        })
      }${saved && h`<div>${option({ title: 'Apagar', icon: 'trash3', danger: true, data: { action: 'remove', asks: '1' } })}</div>`}
      ${sheetFoot(problem, saved ? 'Salvar' : entry ? 'Criar conta e lançar' : 'Criar')}`;
    },
    actions: {
      set({ name, value }) {
        draft[name] = name === 'linkedAccountId' && draft[name] === value ? '' : value;
        sheet.redraw();
      },
      'toggle-option'({ name }) {
        draft[name] = !draft[name];
        if (!draft.business) draft.mei = false;
        sheet.redraw();
      },
      investment() {
        draft.type = draft.type === 'investment' ? 'savings' : 'investment';
        sheet.redraw();
      },
      remove,
      async save() {
        problem = findProblem();
        if (problem) return sheet.redraw();
        await sheet.close();
        if (entry) {
          let entryId = '';
          const undo = app.change((account) => {
            entryId = addWithAccount(account, entry, draft, app.context());
          });
          app.draw();
          return onSaved?.(entryId, undo);
        }
        const cents = draft.isNegative ? -draft.cents : draft.cents;
        const undo = app.change((account) => saveAccount(account, id, { ...draft, cents }, app.context()));
        app.draw();
        app.say(saved ? 'Salvo' : draft.type === 'credit' ? 'Cartão criado' : 'Conta criada', undo);
      },
    },
    inputs: draftInputs(draft, {
      money: ['cents', 'limitCents'],
      text: ['name'],
      number: ['closingDay', 'dueDay'],
    }),
  });
}
