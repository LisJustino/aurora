// O que a pessoa escolhe no Ciclo: o objetivo, a cartela da pílula e a autorização.
import { PILL_ACTIVE_OPTIONS, PILL_PAUSE_OPTIONS, pregnancyProgress } from '../../features/cycle/goal.js';
import { GOALS } from '../../features/cycle/goal-text.js';
import { goalOf } from '../../features/cycle/overview.js';
import { choice, option, selectRow, switchRow } from '../../ui/controls.js';
import { isDay } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { askInSheet, sheetHead } from '../sheet.js';
import { setGoal } from './appointment.js';
import { sheetFoot, textField } from './form.js';

const FULL_PACK = 28;
const USUAL_PILL = { active: 21, pause: 7, time: '21:00', onToday: true };

export const dueDateProblem = (date, today) =>
  !isDay(date) ? 'Falta a data prevista.' : pregnancyProgress(date, today) ? '' : 'Confira a data. São até 40 semanas.';

/** @param {import('../app.js').App} app @param {string} [first] objetivo já escolhido ao abrir */
export function openGoalSheet(app, first) {
  const goal = goalOf(app.account);
  let kind = first || goal.kind;
  let dueDate = goal.dueDate || '';
  let problem = '';

  async function choose(change, message) {
    await sheet.close();
    const undo = app.change((account) => setGoal(account, { ...goalOf(account), ...change }));
    app.drawSmoothly();
    app.say(message, undo);
  }

  const sheet = app.openSheet({
    draw: () => h`${sheetHead('Ciclo', 'muted')}<h2 id="sheet-title">O que você quer acompanhar?</h2>
      <div role="radiogroup" aria-labelledby="sheet-title">${GOALS.map(({ id, title, note, icon }) =>
        choice({ type: 'radio', name: 'goal', value: id, title, note, icon, checked: id === kind }),
      )}</div>${
        kind === 'pregnant' &&
        h`${textField('due', 'Data prevista do parto', dueDate, { type: 'date', min: app.today })}${sheetFoot(problem, 'Acompanhar a gravidez')}`
      }`,
    actions: {
      save() {
        problem = dueDateProblem(dueDate, app.today);
        if (!problem) return void choose({ kind, dueDate, positiveSeen: app.today }, 'Acompanhando a gravidez');
        sheet.redraw();
        sheet.focus('[name=due]');
      },
    },
    changes: {
      goal({ value }) {
        kind = value;
        if (kind === 'pregnant') return sheet.redraw();
        if (kind === goal.kind) return void sheet.close();
        choose({ kind }, GOALS.find(({ id }) => id === kind).title);
      },
      due({ value }) {
        dueDate = value;
        problem = '';
        sheet.redraw();
      },
    },
  });
}

/** @param {import('../app.js').App} app */
export function openPillSheet(app) {
  const { pill } = goalOf(app.account);
  const draft = pill ? { ...pill } : { start: app.today, ...USUAL_PILL };
  let problem = '';

  async function save(next, message) {
    await sheet.close();
    const undo = app.change((account) => setGoal(account, { ...goalOf(account), pill: next }));
    app.drawSmoothly();
    app.say(message, undo);
  }

  const sheet = app.openSheet({
    draw: () => h`${sheetHead('Ciclo', 'muted')}<h2 id="sheet-title">Cartela da pílula</h2>
      ${textField('start', 'Primeiro comprimido da cartela', draft.start, { type: 'date' })}${selectRow({
        label: 'Comprimidos',
        selected: draft.active,
        options: PILL_ACTIVE_OPTIONS.map((value) => [value, value]),
        pick: 'set',
        data: { name: 'active' },
      })}${
        draft.active !== FULL_PACK &&
        selectRow({
          label: 'Dias de pausa',
          selected: draft.pause,
          options: PILL_PAUSE_OPTIONS.map((value) => [value, value || 'Sem pausa']),
          pick: 'set',
          data: { name: 'pause' },
        })
      }${textField('time', 'Que horas você toma?', draft.time || '', { type: 'time' })}
      ${switchRow({ title: 'Mostrar em Hoje', note: 'Aparece todo dia, menos na pausa', icon: 'sun', checked: draft.onToday === true, data: { action: 'on-today' } })}
      ${pill && option({ title: 'Tirar a cartela', icon: 'trash3', danger: true, data: { action: 'remove' } })}${sheetFoot(problem, 'Salvar')}`,
    actions: {
      set({ name, value }) {
        draft[name] = Number(value);
        sheet.redraw();
      },
      'on-today'(_data, input) {
        draft.onToday = /** @type {HTMLInputElement} */ (input).checked;
      },
      save() {
        problem = isDay(draft.start) ? '' : 'Falta o dia em que a cartela começou.';
        if (!problem)
          return void save({ ...draft, pause: draft.active === FULL_PACK ? 0 : draft.pause }, 'Cartela salva');
        sheet.redraw();
        sheet.focus('[name=start]');
      },
      remove: () => save(undefined, 'Cartela tirada'),
    },
    changes: {
      start({ value }) {
        draft.start = value;
      },
      time({ value }) {
        draft.time = value;
      },
    },
  });
}

/** Fecha o Ciclo. Apagar não tem volta, então pergunta antes. @param {import('../app.js').App} app */
export async function askToLeaveCycle(app) {
  const answer = await askInSheet({
    label: 'Ciclo',
    title: 'Retirar a autorização?',
    text: 'O Ciclo fica fechado até você autorizar de novo. Você escolhe se o que já anotou continua guardado ou é apagado. Apagar vale para todos os aparelhos e não tem volta.',
    options: [
      { value: 'keep', title: 'Fechar e manter guardado' },
      { value: 'erase', title: 'Apagar tudo e fechar', kind: 'danger' },
      { value: '', title: 'Voltar' },
    ],
  });
  if (!answer) return;
  const erase = answer === 'erase';
  if (erase)
    app.change((account) => {
      const { prefs } = account.settings;
      account.cycle = [];
      account.cycleLog = {};
      delete prefs.cycleGoal;
      prefs.trash = (prefs.trash || []).filter(
        ({ records }) => !records.every(({ collection }) => ['cycle', 'cycleLog'].includes(collection)),
      );
    });
  try {
    await app.save();
    await app.cycle.revoke({ erase });
  } catch (error) {
    console.error('aurora: a autorização do Ciclo não foi retirada.', error);
    app.say(
      erase
        ? 'Não deu para terminar de apagar. Confira a internet e tente de novo.'
        : 'Não deu certo. Confira a internet e tente de novo.',
    );
  }
  app.draw();
}
