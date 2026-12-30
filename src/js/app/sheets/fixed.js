// A conta fixa inteira: o que mudar aqui vale para os meses que ainda não chegaram.
import { categoryNames, everydayAccounts } from '../../features/finance/entry.js';
import { NAME_LENGTH, removeFixed, saveFixed } from '../../features/finance/wallet.js';
import { option, selectRow, switchRow } from '../../ui/controls.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';
import { accountSelect, amountInput, categoryMark, draftInputs, sheetFoot, textField } from './form.js';

/** @param {import('../app.js').App} app @param {string} id */
export function openFixedSheet(app, id) {
  const { finance, settings } = app.account;
  const fixed = finance.recurring.find((item) => item.id === id);
  if (!fixed) return;
  const draft = {
    desc: fixed.desc || '',
    cents: fixed.cents,
    day: fixed.day,
    category: fixed.category,
    accountId: fixed.accountId,
    paused: fixed.paused === true,
    payCode: fixed.payCode || '',
  };
  let problem = '';
  const names = categoryNames(settings, fixed.type);
  const isExpense = fixed.type === 'out';

  const sheet = app.openSheet({
    draw: () => h`${sheetHead('Todo mês', 'muted')}<h2 id="sheet-title">${fixed.desc || fixed.category}</h2>
      ${amountInput('cents', 'Valor', draft.cents, false)}
      <p class="form-text">Vale para os meses que ainda não chegaram. O que já foi pago não muda.</p>
      <div class="field-pair">${textField('desc', 'Nome', draft.desc, { maxlength: NAME_LENGTH.fixed })}
        ${textField('day', 'Dia do mês', draft.day || '', { inputmode: 'numeric', maxlength: 2 })}</div>
      ${accountSelect(isExpense ? 'Sai de' : 'Cai em', isExpense ? finance.accounts : everydayAccounts(finance), draft.accountId, 'accountId')}
      ${selectRow({
        label: 'Categoria',
        selected: draft.category,
        options: (names.includes(draft.category) ? names : [draft.category, ...names]).map((name) => [
          name,
          name.replace(' > ', ', '),
        ]),
        pick: 'set',
        data: { name: 'category' },
        lead: categoryMark(app.account, draft.category),
      })}${
        isExpense &&
        h`${textField('payCode', 'Código Pix ou do boleto, se quiser', draft.payCode, { maxlength: 600, placeholder: 'Cole aqui para copiar na hora de pagar' })}${
          fixed.payCode &&
          h`<div class="actions"><button class="btn btn-light" type="button" data-action="copy">Copiar código</button></div>`
        }`
      }${switchRow({
        title: 'Pausar',
        note: 'Para de aparecer nos próximos meses',
        icon: 'moon-stars',
        checked: draft.paused,
        data: { action: 'pause' },
      })}<div>${option({ title: 'Apagar', icon: 'trash3', danger: true, data: { action: 'remove' } })}</div>
      ${sheetFoot(problem, 'Salvar')}`,
    actions: {
      set({ name, value }) {
        draft[name] = value;
        sheet.redraw();
      },
      pause() {
        draft.paused = !draft.paused;
      },
      copy: () => app.money.copyCode(id),
      async remove() {
        await sheet.close();
        const undo = app.change((account) => removeFixed(account, id, app.context()));
        app.draw();
        app.say('Foi para a lixeira. O que já foi pago ficou', undo);
      },
      async save() {
        problem = !draft.cents ? 'Falta o valor.' : draft.day < 1 || draft.day > 31 ? 'O dia vai de 1 a 31.' : '';
        if (problem) return sheet.redraw();
        await sheet.close();
        const undo = app.change((account) => saveFixed(account, id, draft, app.context()));
        app.draw();
        app.say('Salvo', undo);
      },
    },
    inputs: draftInputs(draft, { money: ['cents'], text: ['desc', 'payCode'], number: ['day'] }),
  });
}
