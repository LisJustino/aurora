// O que dá para mudar numa tarefa: hora, prioridade, repetição, passos e aviso. Nome, dia e apagar são de `item.js`.
import { durationLabel, hourLabel, joinWords, momentLabel, plural } from '../../features/day/labels.js';
import {
  addStep,
  DURATIONS,
  NOTES_LENGTH,
  removeStep,
  removeTask,
  renameTask,
  repeatOptions,
  ruleOf,
  setDay,
  setDuration,
  setMoment,
  setNotes,
  setNotice,
  setPriority,
  setRepeat,
  setRepeatRule,
  setTime,
  STEP_LENGTH,
  TAG_LENGTH,
  tagsOf,
  TITLE_LENGTH,
  toggleTag,
} from '../../features/planning/edit-task.js';
import { NO_NOTICE, noticeLabel, noticeOf, noticeOptions } from '../../features/reminders/notices.js';
import { normalizeReminders } from '../../features/reminders/plan.js';
import { chip, iconButton, pickerChip, selectRow } from '../../ui/controls.js';
import { DIAS } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { stepList } from '../path.js';
import { chooseNotice, noticeHint } from './notice.js';

const PRIORITIES = ['Normal', 'Importante', 'Principal do dia'];
const MOMENTS = ['', 'manha', 'tarde', 'noite'];
const EXACT = 'hora';
const CUSTOM = 'montar';
const FROM_MONDAY = [1, 2, 3, 4, 5, 6, 0];
const MOST = 30;
const EVERY = {
  days: ['Dias', 'dia', 'dias'],
  weeks: ['Semanas', 'semana', 'semanas'],
  months: ['Meses', 'mês', 'meses'],
  after: ['Dias depois de feita', 'dia depois', 'dias depois'],
};
const PREVIEW = 24;
const clip = (text) => (text.length > PREVIEW ? `${text.slice(0, PREVIEW).trimEnd()}…` : text);

/** A repetição que está sendo montada na folha aberta. Só há uma folha por vez. @type {any} */
let building = null;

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

const amountOf = (rule) => (rule.kind === 'after' ? rule.days : rule.every);
const withAmount = (rule, amount) => ({ ...rule, [rule.kind === 'after' ? 'days' : 'every']: amount });

const ONCE = { days: 'Todo dia', weeks: 'Toda semana', months: 'Todo mês' };

function ruleTitle(rule) {
  const [, one, many] = EVERY[rule.kind];
  const amount = amountOf(rule);
  if (rule.kind === 'after') return plural(amount, one, many);
  return amount === 1 ? ONCE[rule.kind] : `A cada ${plural(amount, one, many)}`;
}

function ruleContent(rule) {
  const amount = amountOf(rule);
  return h`${selectRow({
    label: 'Contar em',
    selected: rule.kind,
    options: Object.entries(EVERY).map(([kind, [title]]) => [kind, title]),
    pick: 'rule-kind',
  })}<div class="stepper">${iconButton({ title: 'Diminuir', icon: 'dash-lg', disabled: amount <= 1, data: { action: 'rule-step', value: -1 } })}
    <b aria-live="polite">${ruleTitle(rule)}</b>${iconButton({
      title: 'Aumentar',
      icon: 'plus-lg',
      disabled: amount >= MOST,
      data: { action: 'rule-step', value: 1 },
    })}</div>${
      rule.kind === 'weeks' &&
      h`<div class="weekdays">${FROM_MONDAY.map(
        (day) =>
          h`<button class="btn chip" type="button" aria-pressed="${String(Boolean(rule.days?.includes(day)))}" aria-label="${DIAS[day]}"
            data-action="rule-day" data-value="${day}">${DIAS[day][0].toUpperCase()}</button>`,
      )}</div>`
    }`;
}

const repeatContent = (repeats) =>
  h`${selectRow({
    label: 'Repete',
    hideLabel: true,
    selected: building ? CUSTOM : repeats.find(({ selected }) => selected)?.value,
    options: [...repeats.map(({ value, title }) => [value, title]), [CUSTOM, 'Montar a repetição']],
    pick: 'repeat',
  })}${building && ruleContent(building)}`;

const tagsContent = (app, { tags = [] }) => {
  const all = tagsOf(app.account);
  return h`${
    all.length > 0 &&
    h`<div class="chips" role="group" aria-label="Etiquetas">${all.map((tag) =>
      chip({ title: tag, selected: tags.includes(tag), data: { action: 'tag', value: tag } }),
    )}</div>`
  }<input class="form-control" name="tag" maxlength="${TAG_LENGTH}" autocomplete="off" enterkeyhint="done"
    aria-label="Nova etiqueta" placeholder="Nova etiqueta">${hint('Em Buscar, a etiqueta acha todas as tarefas dela.')}`;
};

const durationContent = ({ duration = 0 }) =>
  selectRow({
    label: 'Duração',
    hideLabel: true,
    selected: duration,
    options: [
      [0, 'Sem duração'],
      ...[...new Set([...DURATIONS, ...(duration ? [duration] : [])])]
        .sort((a, b) => a - b)
        .map((minutes) => [minutes, durationLabel(minutes)]),
    ],
    pick: 'duration',
  });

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
          content: () => repeatContent(repeats),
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
      row('duration', {
        title: 'Duração',
        icon: 'hourglass-split',
        value: task.duration ? durationLabel(task.duration) : 'Sem duração',
        content: () => durationContent(task),
      }),
      row('tags', {
        title: 'Etiquetas',
        icon: 'tag',
        value: task.tags?.length ? clip(joinWords(task.tags)) : 'Nenhuma',
        content: () => tagsContent(app, task),
      }),
      row('notes', {
        title: 'Anotação',
        icon: 'chat-square-text',
        value: task.notes ? clip(task.notes) : 'Nenhuma',
        content: () =>
          h`<textarea class="form-control" name="notes" rows="4" maxlength="${NOTES_LENGTH}" aria-label="Anotação"
            placeholder="Endereço, telefone, o que levar">${task.notes || ''}</textarea>`,
      }),
    ];
  },

  actions(app, { edit, choose }) {
    building = null;
    const build = (rule) => {
      building = rule;
      edit((account, task) => setRepeatRule(account, task, rule, app.context()));
    };
    return {
      moment: ({ moment }) => choose((account, task) => setMoment(account, task, moment, app.context())),
      priority: ({ value }) => choose((account, task) => setPriority(account, task, Number(value), app.context())),
      repeat({ value }) {
        if (value !== CUSTOM) {
          building = null;
          return void choose((account, task) => setRepeat(account, task, value, app.context()));
        }
        edit((account, task) => {
          building = ruleOf(task, app.today);
          setRepeatRule(account, task, building, app.context());
        });
      },
      'rule-kind'({ value }) {
        const amount = amountOf(building);
        const days = building.kind === 'weeks' ? building.days : undefined;
        build(
          value === 'after'
            ? { kind: value, days: amount }
            : { kind: value, every: amount, ...(days && value === 'weeks' ? { days } : {}) },
        );
      },
      'rule-step': ({ value }) =>
        build(withAmount(building, Math.min(MOST, Math.max(1, amountOf(building) + Number(value))))),
      'rule-day'({ value }) {
        const day = Number(value);
        const { days = [] } = building;
        const next = days.includes(day) ? days.filter((other) => other !== day) : [...days, day].sort((a, b) => a - b);
        if (next.length) build({ ...building, days: next });
      },
      tag: ({ value }) => edit((account, task) => toggleTag(account, task, value)),
      duration: ({ value }) => choose((_account, task) => setDuration(task, Number(value))),
      'remove-step': ({ step }) => edit((_account, task) => removeStep(task, step)),
      async notice({ value }) {
        const settings = await chooseNotice(app, value);
        if (!settings) return;
        choose((account, task) => {
          Object.assign(account.settings.prefs, settings);
          setNotice(task, value);
        });
      },
    };
  },

  changes: (app, { edit }) => ({
    time: ({ value }) => edit((account, task) => setTime(account, task, value, app.context())),
    notes: ({ value }) => edit((_account, task) => setNotes(task, value)),
    tag(input) {
      edit((account, task) => !task.tags?.includes(input.value.trim()) && toggleTag(account, task, input.value));
      input.value = '';
    },
    step(input) {
      edit((_account, task) => addStep(task, input.value));
      input.value = '';
    },
  }),
};
