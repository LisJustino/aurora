// Os formulários curtos do "+": tarefa, compromisso e hábito.
import { addDayEntry } from '../../features/day/write.js';
import { addHabit, HABIT_NAME_LENGTH } from '../../features/habits/edit-habit.js';
import { chip, pickerChip, selectRow } from '../../ui/controls.js';
import { dateLabel } from '../../features/day/labels.js';
import { addDays } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';
import { setNotice } from '../../features/planning/edit-task.js';
import { NO_NOTICE, noticeFits, noticeOf, noticeOptions } from '../../features/reminders/notices.js';
import { normalizeReminders } from '../../features/reminders/plan.js';
import { chooseNotice, noticeHint, offerNotice } from './notice.js';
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
  /** O aviso escolhido aqui. Vazio segue o combinado em Ajustes. */
  let notice = '';
  /** O que muda em Ajustes quando o primeiro aviso é ligado por aqui. */
  const reminderSettings = {};
  const noticeNow = () => notice || noticeOf(draft, normalizeReminders(app.account.settings.prefs.reminders));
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
      const task = account.tasks.find((other) => other.id === id);
      if (notice && task) {
        Object.assign(account.settings.prefs, reminderSettings);
        setNotice(task, notice);
      }
    });
    app.drawSmoothly();
    const message = isAppointment ? 'Compromisso marcado' : 'Tarefa criada';
    if (notice || !offerNotice(app, id, message)) app.say(message, undo);
  }

  const sheet = app.openSheet({
    draw() {
      const near = [app.today, addDays(app.today, 1)];
      const isOther = !near.includes(draft.day);
      return h`${sheetHead('Adicionar', 'muted')}<h2 id="sheet-title">${isAppointment ? 'Novo compromisso' : 'Nova tarefa'}</h2>
        ${textField('title', 'Nome', draft.title, { maxlength: NAME_LENGTH, enterkeyhint: 'done', placeholder: isAppointment ? 'Ex.: dentista' : 'Ex.: comprar pão' })}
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
        ${selectRow({
          label: 'Aviso',
          selected: noticeNow(),
          pick: 'notice',
          options: noticeOptions(draft, noticeNow()).map(({ value, title }) => [value, title]),
        })}${notice && notice !== NO_NOTICE && noticeHint(app) && h`<p class="muted">${noticeHint(app)}</p>`}
        ${sheetFoot(problem, isAppointment ? 'Marcar compromisso' : 'Salvar tarefa')}`;
    },
    actions: {
      day({ value }) {
        draft.day = value;
        sheet.redraw();
      },
      time({ value }) {
        draft.time = value;
        // Aviso contado pela hora não vale sem hora, e o contrário também.
        if (notice && !noticeFits(draft, notice)) notice = '';
        problem = '';
        sheet.redraw();
      },
      async notice({ value }) {
        const settings = await chooseNotice(app, value);
        if (settings) {
          notice = value;
          Object.assign(reminderSettings, settings);
        }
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
