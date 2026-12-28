// Os formulários curtos do "+": tarefa, compromisso e hábito.
import { addDayEntry } from '../../features/day/write.js';
import { addHabit, HABIT_NAME_LENGTH } from '../../features/habits/edit-habit.js';
import { chip, pickerChip, selectRow } from '../../ui/controls.js';
import { dateLabel } from '../../features/day/labels.js';
import { addDays } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';
import { offerNotice } from './notice.js';
import { sheetFoot, textField } from './form.js';

const HOURS = Array.from({ length: 48 }, (_, half) => {
  const time = `${String(Math.floor(half / 2)).padStart(2, '0')}:${half % 2 ? '30' : '00'}`;
  return [time, time];
});
const NAME_LENGTH = 200;

/**
 * @param {import('../app.js').App} app
 * @param {boolean} [isAppointment] compromisso é uma tarefa com hora marcada
 */
export function openNewTaskSheet(app, isAppointment = false) {
  const draft = { title: '', day: app.today, time: '' };
  let problem = '';

  async function save() {
    const title = draft.title.trim();
    if (!title || (isAppointment && !draft.time)) {
      problem = title ? 'Falta a hora.' : 'Falta o nome.';
      return sheet.redraw();
    }
    await sheet.close();
    let id = '';
    const entry = { kind: 'task', title, day: draft.day, time: draft.time, moment: '', cents: 0, important: false };
    const undo = app.change((account) => {
      id = addDayEntry(
        account,
        /** @type {import('../../features/day/write.js').DayEntry} */ (entry),
        app.context().now,
      );
    });
    app.drawSmoothly();
    const message = isAppointment ? 'Compromisso marcado' : 'Tarefa criada';
    if (!offerNotice(app, id, message)) app.say(message, undo);
  }

  const sheet = app.openSheet({
    draw() {
      const near = [app.today, addDays(app.today, 1)];
      const isOther = !near.includes(draft.day);
      return h`${sheetHead('Adicionar', 'muted')}<h2 id="sheet-title">${isAppointment ? 'Novo compromisso' : 'Nova tarefa'}</h2>
        ${textField('title', 'Nome', draft.title, { maxlength: NAME_LENGTH, enterkeyhint: 'done' })}
        <h3 class="sheet-label">Quando</h3><div class="chips" role="group" aria-label="Quando">${near.map(
          (day, index) =>
            chip({
              title: index ? 'Amanhã' : 'Hoje',
              selected: draft.day === day,
              data: { action: 'day', value: day },
            }),
        )}${pickerChip({
          type: 'date',
          name: 'date',
          title: isOther ? dateLabel(draft.day) : 'Outro dia',
          value: draft.day,
          selected: isOther,
        })}</div>
        ${selectRow({
          label: 'Hora',
          selected: draft.time,
          pick: 'time',
          options: [['', isAppointment ? 'Escolha a hora' : 'Sem hora'], ...HOURS],
        })}
        ${sheetFoot(problem, isAppointment ? 'Marcar compromisso' : 'Salvar tarefa')}`;
    },
    actions: {
      day({ value }) {
        draft.day = value;
        sheet.redraw();
      },
      time({ value }) {
        draft.time = value;
        problem = '';
        sheet.redraw();
      },
      save,
    },
    inputs: {
      title({ value }) {
        draft.title = value;
      },
    },
    changes: {
      date({ value }) {
        if (value) draft.day = value;
        sheet.redraw();
      },
    },
  });
}

/** @param {import('../app.js').App} app */
export function openNewHabitSheet(app) {
  let name = '';
  let problem = '';

  async function save() {
    if (!name.trim()) {
      problem = 'Falta o nome.';
      return sheet.redraw();
    }
    let id = '';
    const undo = app.change((account) => {
      id = addHabit(account, name, app.context());
    });
    if (!id) {
      problem = 'Você já tem esse hábito.';
      return sheet.redraw();
    }
    await sheet.close();
    app.drawSmoothly();
    app.say('Hábito criado', undo);
  }

  const sheet = app.openSheet({
    draw: () => h`${sheetHead('Adicionar', 'muted')}<h2 id="sheet-title">Novo hábito</h2>
      ${textField('name', 'Nome', name, { maxlength: HABIT_NAME_LENGTH, placeholder: 'Ex.: Beber água', enterkeyhint: 'done' })}
      ${sheetFoot(problem, 'Criar hábito')}`,
    actions: { save },
    inputs: {
      name({ value }) {
        name = value;
      },
    },
  });
}
