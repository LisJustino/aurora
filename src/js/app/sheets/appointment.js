// Uma consulta do Ciclo e o que perguntar nela.
import { MAX_QUESTIONS, QUESTION_MAX_LENGTH, withoutQuestion, withQuestion } from '../../features/cycle/goal.js';
import { goalOf } from '../../features/cycle/overview.js';
import { iconButton, option } from '../../ui/controls.js';
import { textInput } from '../../ui/fields.js';
import { list, listRow } from '../../ui/lists.js';
import { isDay } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { newId } from '../../utils/ids.js';
import { sheetHead } from '../sheet.js';
import { draftInputs, sheetFoot, textField } from './form.js';

const TITLE_LENGTH = 80;

export const setGoal = (account, goal) => {
  account.settings.prefs.cycleGoal = goal;
};

/** @param {import('../app.js').App} app @param {string} [id] sem id, marca uma nova */
export function openAppointmentSheet(app, id) {
  const { kind, appointments = [] } = goalOf(app.account);
  const current = appointments.find((other) => other.id === id);
  const draft = { title: '', date: '', time: '', ...current };
  let problem = '';

  const sheet = app.openSheet({
    draw: () => h`${sheetHead('Para a consulta', 'muted')}<h2 id="sheet-title">${current ? 'Consulta' : 'Nova consulta'}</h2>
      ${textField('title', 'O que é', draft.title, { maxlength: TITLE_LENGTH, placeholder: kind === 'pregnant' ? 'Ex.: pré-natal' : 'Ex.: ginecologista' })}
      <div class="field-pair">${textField('date', 'Dia', draft.date, { type: 'date', ...(current ? {} : { min: app.today }) })}
        ${textField('time', 'Hora', draft.time, { type: 'time' })}</div>
      ${current && option({ title: 'Apagar', icon: 'trash3', danger: true, data: { action: 'remove' } })}
      ${sheetFoot(problem, current ? 'Salvar' : 'Marcar')}`,
    actions: {
      async save() {
        problem = !isDay(draft.date)
          ? 'Falta o dia.'
          : draft.date < app.today && draft.date !== current?.date
            ? 'Esse dia já passou.'
            : '';
        if (problem) {
          sheet.redraw();
          return sheet.focus('[name=date]');
        }
        await sheet.close();
        const { title, date, time } = draft;
        const saved = { ...current, id: current?.id || newId(), title: title.trim() || 'Consulta', date, time };
        finish(current ? 'Consulta salva' : 'Consulta marcada', (others) => [...others, saved]);
      },
      async remove() {
        await sheet.close();
        finish('Consulta apagada', (others) => others);
      },
    },
    inputs: draftInputs(draft, { text: ['title', 'date', 'time'] }),
  });

  function finish(message, change) {
    const undo = app.change((account) => {
      const goal = goalOf(account);
      setGoal(account, { ...goal, appointments: change((goal.appointments || []).filter((other) => other.id !== id)) });
    });
    app.drawSmoothly();
    app.say(message, undo);
  }
}

/** @param {import('../app.js').App} app */
export function openQuestionsSheet(app) {
  const questions = () => goalOf(app.account).questions || [];
  const questionRow = ({ id, text }) =>
    listRow({
      title: text,
      trail: iconButton({ title: `Tirar ${text}`, icon: 'x-lg', quiet: true, data: { action: 'remove', id } }),
    });

  function add() {
    const input = /** @type {HTMLInputElement} */ (document.querySelector('.sheet [name=question]'));
    const text = input.value.trim();
    if (!text) return input.focus();
    if (questions().length >= MAX_QUESTIONS) return app.say(`Dá para guardar até ${MAX_QUESTIONS} perguntas`);
    input.value = '';
    app.change((account) => setGoal(account, withQuestion(goalOf(account), text, newId())));
    app.draw();
    input.focus();
  }

  app.openSheet({
    draw: () => h`${sheetHead('Para a consulta', 'muted')}<h2 id="sheet-title">Perguntas para levar</h2>
      ${questions().length ? list(questions().map(questionRow)) : h`<p class="muted">Elas entram no resumo em PDF.</p>`}
      ${textInput('cycle-question', { name: 'question', maxlength: QUESTION_MAX_LENGTH, autocomplete: 'off', enterkeyhint: 'done', 'aria-label': 'Nova pergunta', placeholder: 'Escreva uma pergunta' })}
      ${sheetFoot('', 'Adicionar')}`,
    actions: {
      save: add,
      remove({ id }) {
        app.change((account) => setGoal(account, withoutQuestion(goalOf(account), id)));
        app.draw();
      },
    },
    changes: { question: () => {} },
    onOpen: (body, signal) =>
      body.addEventListener(
        'keydown',
        (event) => {
          if (event.key === 'Enter' && /** @type {HTMLInputElement} */ (event.target).name === 'question') add();
        },
        { signal },
      ),
  });
}
