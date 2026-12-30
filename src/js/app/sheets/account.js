// Criar e mudar uma conta ou um cartão.
import { confirmInModal } from '../../ui/confirm.js';
import { relativeDay } from '../../features/day/labels.js';
import { addWithAccount } from '../../features/day/write.js';
import { BANKS, bankOf } from '../../features/finance/banks.js';
import { accountBalance } from '../../features/finance/calculations.js';
import { everydayAccounts } from '../../features/finance/entry.js';
import { accountInUse, entriesOf, NAME_LENGTH, removeAccount, saveAccount } from '../../features/finance/wallet.js';
import { bankLogo } from '../../ui/bank-logo.js';
import { option, segmented, selectRow, switchRow } from '../../ui/controls.js';
import { duo } from '../../ui/icons.js';
import { brl } from '../../utils/currency.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';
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

/** @param {any} saved nada quando a conta é nova @param {string} type @param {number} balance */
function draftOf(saved, type, balance) {
  const isSavedCard = saved?.type === 'credit';
  return {
    name: saved?.name || '',
    type: saved?.type || type,
    // No cartão, a folha pergunta a dívida, e crédito a favor não é dívida.
    cents: isSavedCard ? Math.max(0, -balance) : Math.abs(balance),
    isNegative: !isSavedCard && balance < 0,
    limitCents: saved?.limitCents || 0,
    closingDay: saved?.closingDay || 0,
    dueDay: saved?.dueDay || 0,
    linkedAccountId: saved?.linkedAccountId || '',
    bank: saved?.bank || '',
    business: saved?.pj === true,
    mei: Array.isArray(saved?.mei),
  };
}

/** Pergunta antes de apagar, e diz o que vai junto. @param {import('../app.js').App} app @param {any} saved */
async function askToRemove(app, { id, name }) {
  const count = entriesOf(app.account, id);
  const yes = await confirmInModal(document.body, {
    title: `Apagar ${name}?`,
    text: count
      ? `Os ${count} lançamentos dela vão juntos para a lixeira, por 30 dias.`
      : 'Ela fica na lixeira por 30 dias.',
    yes: 'Sim, apagar',
  });
  if (!yes) return;
  const undo = app.change((account) => removeAccount(account, id, app.context().now));
  if (window.location.search.includes(id)) app.openScreen('contas');
  app.draw();
  app.say('Foi para a lixeira', undo);
}

/**
 * @param {import('../app.js').App} app
 * @param {{ id?: string, type?: string, isMei?: boolean, entry?: import('../../features/day/write.js').DayEntry,
 *   onSaved?: (entryId: string, undo: () => void) => void }} [options] sem `id`, cria. `isMei` já liga a empresa e o MEI. `entry` é o dinheiro escrito
 *   antes de existir uma conta: a folha pede só o essencial, guarda os dois juntos e avisa por `onSaved`
 */
export function openAccountSheet(app, { id = '', type = 'checking', isMei = false, entry, onSaved } = {}) {
  const { finance } = app.account;
  const saved = finance.accounts.find((account) => account.id === id);
  const draft = draftOf(saved, type, saved ? accountBalance(saved, finance.tx) : 0);
  if (isMei) Object.assign(draft, { business: true, mei: true });
  // Mudar só o nome não mexe no saldo.
  let hasNewBalance = !saved;
  let problem = '';

  const fields = draftInputs(draft, {
    money: ['cents', 'limitCents'],
    text: ['name'],
    number: ['closingDay', 'dueDay'],
  });
  const dayField = (name, label) =>
    textField(name, label, draft[name] || '', { inputmode: 'numeric', maxlength: 2, placeholder: 'Dia' });

  function findProblem() {
    if (!draft.name.trim()) return 'Falta o nome.';
    if (draft.closingDay > 31 || draft.dueDay > 31) return 'O dia vai de 1 a 31.';
    return '';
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
        lead: bankLogo(bankOf(draft)) || duo('bank2'),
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
        if (name === 'isNegative') hasNewBalance = true;
        if (!draft.business) draft.mei = false;
        sheet.redraw();
      },
      investment() {
        draft.type = draft.type === 'investment' ? 'savings' : 'investment';
        sheet.redraw();
      },
      async remove() {
        const reason = accountInUse(app.account, id);
        if (reason) return app.say(reason);
        await sheet.close();
        await askToRemove(app, saved);
      },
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
        const typed = draft.isNegative ? -draft.cents : draft.cents;
        const next = { ...draft, cents: hasNewBalance ? typed : undefined };
        const undo = app.change((account) => saveAccount(account, id, next, app.context()));
        app.draw();
        app.say(saved ? 'Salvo' : draft.type === 'credit' ? 'Cartão criado' : 'Conta criada', undo);
      },
    },
    inputs: {
      ...fields,
      cents(input) {
        fields.cents(input);
        hasNewBalance = true;
      },
    },
  });
}
