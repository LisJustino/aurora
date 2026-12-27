// O objetivo de juntar dinheiro: criar, mudar, guardar e tirar.
import { addToGoal, goalsWithProgress, NAME_LENGTH, removeGoal, saveGoal } from '../../features/finance/wallet.js';
import { option, segmented } from '../../ui/controls.js';
import { goalSun } from '../../ui/goal.js';
import { brl } from '../../utils/currency.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';
import { celebrateMoneyGoal, moneyGoalShare } from './milestone.js';
import { amountInput, draftInputs, labeledAmount, sheetFoot, textField } from './form.js';

const find = (app, id) => goalsWithProgress(app.account.finance).find(({ goal }) => goal.id === id);

/** @param {import('../app.js').App} app @param {string} id vazio cria */
export function openMoneyGoalSheet(app, id) {
  const found = find(app, id);
  const linked = app.account.finance.accounts.find((account) => account.id === found?.goal.linkedAccountId);
  const draft = {
    name: found?.goal.name || '',
    targetCents: found?.goal.targetCents || 0,
    savedCents: found?.goal.savedCents || 0,
    deadline: found?.goal.deadline || '',
  };
  let problem = '';

  const sheet = app.openSheet({
    draw: () => h`${sheetHead(found ? 'Objetivo' : 'Planos', 'muted')}<h2 id="sheet-title">${found?.goal.name || 'Novo objetivo'}</h2>${
      found &&
      h`<div class="goal-sun">${goalSun(found.share)}</div><p class="lead num">${brl(found.cents)} de ${brl(found.goal.targetCents)}</p>`
    }${textField('name', 'O que você quer', draft.name, { maxlength: NAME_LENGTH.goal, placeholder: 'Ex.: viagem' })}
    ${labeledAmount('targetCents', 'Quanto custa', draft.targetCents)}${
      linked
        ? h`<p class="form-text">Acompanha o saldo de ${linked.name}.</p>`
        : labeledAmount('savedCents', 'Quanto já tem', draft.savedCents)
    }${textField('deadline', 'Até quando, se houver', draft.deadline, { type: 'date' })}${
      found && h`<div>${option({ title: 'Apagar', icon: 'trash3', danger: true, data: { action: 'remove' } })}</div>`
    }${sheetFoot(problem, found ? 'Salvar' : 'Criar')}`,
    actions: {
      async remove() {
        await sheet.close();
        const undo = app.change((account) => removeGoal(account, id, app.context().now));
        app.draw();
        app.say('Foi para a lixeira', undo);
      },
      async save() {
        problem = !draft.name.trim() ? 'Falta o nome.' : draft.targetCents ? '' : 'Falta dizer quanto custa.';
        if (problem) return sheet.redraw();
        await sheet.close();
        const undo = app.change((account) => saveGoal(account, id, draft));
        app.draw();
        app.say(found ? 'Salvo' : 'Objetivo criado', undo);
      },
    },
    inputs: draftInputs(draft, { money: ['targetCents', 'savedCents'], text: ['name'] }),
    changes: {
      deadline({ value }) {
        draft.deadline = value;
      },
    },
  });
}

/** @param {import('../app.js').App} app @param {string} id */
export function openSaveSheet(app, id) {
  const { goal } = find(app, id);
  const draft = { cents: 0, mode: 'in' };
  let problem = '';
  const sheet = app.openSheet({
    draw: () => h`${sheetHead('Objetivo', 'muted')}<h2 id="sheet-title">${goal.name}</h2>${segmented('O que fazer', [
      { title: 'Guardar', selected: draft.mode === 'in', data: { action: 'mode', mode: 'in' } },
      { title: 'Tirar', selected: draft.mode === 'out', data: { action: 'mode', mode: 'out' } },
    ])}${amountInput('cents', 'Valor', draft.cents, false)}
    <p class="form-text">Só anota no objetivo. O saldo das contas não muda.</p>
    ${sheetFoot(problem, draft.mode === 'in' ? 'Guardar' : 'Tirar')}`,
    actions: {
      mode({ mode }) {
        draft.mode = mode;
        sheet.redraw();
      },
      async save() {
        problem = draft.cents ? '' : 'Falta o valor.';
        if (problem) return sheet.redraw();
        await sheet.close();
        const before = moneyGoalShare(app, id);
        const undo = app.change((account) => addToGoal(account, id, draft.mode === 'in' ? draft.cents : -draft.cents));
        app.draw();
        if (before < 1 && moneyGoalShare(app, id) >= 1) return celebrateMoneyGoal(app, id, undo);
        app.say(draft.mode === 'in' ? 'Guardado' : 'Retirado', undo);
      },
    },
    inputs: draftInputs(draft, { money: ['cents'] }),
  });
}
