// O que dá para mudar numa tarefa: hora, prioridade, repetição, passos e aviso. Nome, dia e apagar são de `item.js`.
import { hourLabel, momentLabel } from '../../features/day/labels.js';
import {
  addStep,
  removeStep,
  removeTask,
  renameTask,
  repeatOptions,
  setDay,
  setMoment,
  setNotice,
  setPriority,
  setRepeat,
  setTime,
  STEP_LENGTH,
  TITLE_LENGTH,
} from '../../features/planning/edit-task.js';
import { NO_NOTICE, noticeLabel, noticeOf, noticeOptions } from '../../features/reminders/notices.js';
import { normalizeReminders } from '../../features/reminders/plan.js';
import { iconButton, pickerChip, selectRow } from '../../ui/controls.js';
import { h } from '../../utils/dom.js';
import { stepList } from '../path.js';
import { chooseNotice, noticeHint } from './notice.js';

const PRIORITIES = ['Normal', 'Importante', 'Principal do dia'];
const MOMENTS = ['', 'manha', 'tarde', 'noite'];
const EXACT = 'hora';

const hint = (text) => h`<p class="form-text">${text}</p>`;

const removeStepButton = ({ id, title }) =>
  iconButton({ title: `Tirar ${title}`, icon: 'x-lg', quiet: true, data: { action: 'remove-step', step: id } });

function timeRows(item, task) {
  const time = item.hour === null ? '' : hourLabel(item.hour);
  return h`${selectRow({
    label: 'Hora',
    hideLabel: true,
    selected: time ? EXACT : item.moment,
    options: [
      ...MOMENTS.map((moment) => [moment, momentLabel(moment) || 'Sem hora']),
      ...(time ? [[EXACT, time]] : []),
    ],
    pick: 'moment',
    data: { key: 'moment' },
  })}<div class="chips">${pickerChip({ type: 'time', name: 'time', title: 'Hora exata', value: task.time, selected: Boolean(time) })}</div>`;
}

const stepsContent = (item) => h`${
  item.steps ? stepList(item, removeStepButton) : h`<p class="muted">Bom para rotinas: abre os passos no seu dia.</p>`
}<input class="form-control" name="step" maxlength="${STEP_LENGTH}" autocomplete="off" enterkeyhint="done"
  aria-label="Novo passo" placeholder="Novo passo">`;

function noticeContent(app, task, notice) {
  const options = noticeOptions(task, notice).map(({ value, title }) => [value, title]);
  return h`${selectRow({ label: 'Aviso', hideLabel: true, selected: notice, options, pick: 'notice' })}${
    notice === NO_NOTICE && hint(noticeHint(app))
  }`;
}

/** @type {import('./item.js').Editor} */
export const taskEditor = {
  nameLength: TITLE_LENGTH,
  canLoseDate: true,
  find: (account, id) => account.tasks.find((task) => task.id === id),
  rename: renameTask,
  setDay,
  remove: (account, task, { now }) => removeTask(account, task, now),

  rows(app, item, task, row) {
    const repeats = repeatOptions(task, app.today);
    const notice = noticeOf(task, normalizeReminders(app.account.settings.prefs.reminders));
    const steps = item.steps || [];
    return [
      row('time', {
        title: 'Hora',
        icon: 'clock',
        value: item.hour === null ? momentLabel(item.moment) || 'Sem hora' : hourLabel(item.hour),
        content: () => timeRows(item, task),
      }),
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
          })}${hint('A principal fica no topo do dia. Só uma por dia.')}`,
      }),
      // Depois de feita, quem repete e avisa é a próxima.
      !item.done &&
        row('repeat', {
          title: 'Repete',
          icon: 'arrow-repeat',
          value: repeats.find(({ selected }) => selected)?.title,
          content: () =>
            selectRow({
              label: 'Repete',
              hideLabel: true,
              selected: repeats.find(({ selected }) => selected)?.value,
              options: repeats.map(({ value, title }) => [value, title]),
              pick: 'repeat',
            }),
        }),
      row('steps', {
        title: 'Passos',
        icon: 'list-check',
        value: steps.length ? `${steps.filter(({ done }) => done).length} de ${steps.length}` : 'Nenhum',
        content: () => stepsContent(item),
      }),
      !item.done &&
        item.day &&
        row('notice', {
          title: 'Aviso',
          icon: 'alarm',
          value: noticeLabel(task, notice),
          content: () => noticeContent(app, task, notice),
        }),
    ];
  },

  actions: (app, { edit, choose }) => ({
    moment: ({ moment }) => choose((account, task) => setMoment(account, task, moment, app.context())),
    priority: ({ value }) => choose((account, task) => setPriority(account, task, Number(value), app.context())),
    repeat: ({ value }) => choose((account, task) => setRepeat(account, task, value, app.context())),
    'remove-step': ({ step }) => edit((_account, task) => removeStep(task, step)),
    async notice({ value }) {
      const settings = await chooseNotice(app, value);
      if (!settings) return;
      choose((account, task) => {
        Object.assign(account.settings.prefs, settings);
        setNotice(task, value);
      });
    },
  }),

  changes: (app, { edit }) => ({
    time: ({ value }) => edit((account, task) => setTime(account, task, value, app.context())),
    step(input) {
      edit((_account, task) => addStep(task, input.value));
      input.value = '';
    },
  }),
};
