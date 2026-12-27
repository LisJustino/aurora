// O que dá para mudar num hábito: momento, dias, meta e aviso. Nome e apagar são de `item.js`.
import { hourLabel, momentLabel, quantity } from '../../features/day/labels.js';
import { addAmount } from '../../features/day/resolve.js';
import { habitItem } from '../../features/day/describe.js';
import { isAvoid } from '../../features/habits/days.js';
import {
  HABIT_NAME_LENGTH,
  HABIT_UNITS,
  habitNotice,
  pauseHabit,
  removeHabit,
  renameHabit,
  setHabitKind,
  setHabitMoment,
  setHabitNotice,
  stepHabitTarget,
  toggleHabitWeekday,
} from '../../features/habits/edit-habit.js';
import { habitKind, isWaterHabit } from '../../features/habits/model.js';
import { NO_NOTICE } from '../../features/reminders/notices.js';
import { normalizeReminders } from '../../features/reminders/plan.js';
import { iconButton, option, pickerChip, selectRow } from '../../ui/controls.js';
import { habitMonth } from '../../ui/habit.js';
import { DIAS } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { dayMarks, initialOf, lastDays, markDay } from '../screens/habits.js';
import { chooseNotice, noticeHint } from './notice.js';

const FOUR_WEEKS = 28;
const MOMENTS = ['', 'manha', 'tarde', 'noite'];
const FROM_MONDAY = [1, 2, 3, 4, 5, 6, 0];
const WORK_DAYS = '1,2,3,4,5';
const KINDS = [
  ['do', 'Sim ou não'],
  ['count', 'Com número'],
  ['avoid', 'Evitar'],
];
const NOTICE_TIMES = ['08:00', '14:00', '20:00'];

const timeLabel = (time) => {
  const [hour, minute] = time.split(':').map(Number);
  return hourLabel(hour + minute / 60);
};
const momentName = (moment) => momentLabel(moment) || 'O dia todo';

function daysLabel({ days }) {
  if (days.length === 7) return 'Todos';
  if ([...days].sort().join() === WORK_DAYS) return 'Dias úteis';
  return days.length < 4
    ? FROM_MONDAY.filter((day) => days.includes(day))
        .map((day) => DIAS[day])
        .join(', ')
    : `${days.length} por semana`;
}

const weekdayChips = ({ days }) =>
  h`<div class="weekdays">${FROM_MONDAY.map(
    (day) =>
      h`<button class="btn chip" type="button" aria-pressed="${String(days.includes(day))}" aria-label="${DIAS[day]}"
        data-action="weekday" data-value="${day}">${DIAS[day][0].toUpperCase()}</button>`,
  )}</div>`;

const stepper = ({ total, unit }) =>
  h`<div class="stepper">${iconButton({ title: 'Diminuir a meta', icon: 'dash-lg', data: { action: 'target', value: -1 } })}
    <b aria-live="polite">${quantity(total, unit)}</b>${iconButton({ title: 'Aumentar a meta', icon: 'plus-lg', data: { action: 'target', value: 1 } })}</div>`;

function targetContent({ amount }, habit) {
  if (isWaterHabit(habit)) return stepper(amount);
  const units = HABIT_UNITS.includes(habit.unit) || !habit.unit ? HABIT_UNITS : [habit.unit, ...HABIT_UNITS];
  return h`${selectRow({
    label: 'Tipo de meta',
    hideLabel: true,
    selected: habitKind(habit),
    options: KINDS,
    pick: 'kind',
  })}${
    amount &&
    h`${stepper(amount)}${selectRow({
      label: 'Unidade',
      hideLabel: true,
      selected: habit.unit,
      options: units.map((value) => [value, value]),
      pick: 'unit',
    })}`
  }`;
}

function noticeContent(app, time) {
  const isOther = Boolean(time) && !NOTICE_TIMES.includes(time);
  return h`${selectRow({
    label: 'Aviso',
    hideLabel: true,
    selected: time || NO_NOTICE,
    options: [
      [NO_NOTICE, 'Sem aviso'],
      ...NOTICE_TIMES.map((value) => [value, timeLabel(value)]),
      ...(isOther ? [[time, timeLabel(time)]] : []),
    ],
    pick: 'notice',
  })}<div class="chips">${pickerChip({ type: 'time', name: 'notice', title: 'Outra hora', value: time, selected: isOther })}</div>${
    !time && h`<p class="form-text">${noticeHint(app)}</p>`
  }`;
}

/** @type {import('./item.js').Editor} */
export const habitEditor = {
  nameLength: HABIT_NAME_LENGTH,
  canLoseDate: false,
  hasNoDate: true,
  find: (account, id) => account.habits.find((habit) => habit.id === id),
  rename: renameHabit,
  setDay() {},
  remove: (account, habit, { now }) => removeHabit(account, habit, now),

  lead(app, habit) {
    const days = dayMarks(app, habit, FOUR_WEEKS);
    const count = days.filter(({ share }) => share >= 1).length;
    return h`<h3 class="form-label">Últimas quatro semanas</h3>${habitMonth(
      `Cumprido em ${count} dos últimos ${FOUR_WEEKS} dias`,
      lastDays(app.today, 7).map((day) => ({ initial: initialOf(day) })),
      days,
    )}<p class="form-text">${
      isAvoid(habit)
        ? 'Teve uma recaída? Toque no dia. A contagem recomeça, e o que passou continua aqui.'
        : 'Toque num dia que passou para marcar ou desmarcar.'
    }</p>`;
  },

  rows(app, item, habit, row) {
    const notice = normalizeReminders(app.account.settings.prefs.reminders).on ? habitNotice(habit) : '';
    return [
      row('moment', {
        title: 'Momento',
        icon: 'clock',
        value: momentName(item.moment),
        content: () =>
          selectRow({
            label: 'Momento',
            hideLabel: true,
            selected: item.moment,
            options: MOMENTS.map((moment) => [moment, momentName(moment)]),
            pick: 'moment',
            data: { key: 'moment' },
          }),
      }),
      row('days', {
        title: 'Dias',
        icon: 'calendar-week',
        value: daysLabel(habit),
        content: () => weekdayChips(habit),
      }),
      row('target', {
        title: 'Meta',
        icon: 'flag',
        value: item.amount
          ? quantity(item.amount.total, item.amount.unit)
          : KINDS.find(([kind]) => kind === habitKind(habit))[1],
        content: () => targetContent(item, habit),
      }),
      row('notice', {
        title: 'Aviso',
        icon: 'alarm',
        value: notice ? timeLabel(notice) : 'Sem aviso',
        content: () => noticeContent(app, notice),
      }),
      (habit.status || 'active') === 'active' &&
        option({ title: 'Pausar', icon: 'moon-stars', data: { action: 'pause' } }),
    ];
  },

  actions(app, { id, edit, choose, close }) {
    /** A meta mudou, então o dia de hoje pode ter ficado cumprido ou voltado a faltar. */
    const editTarget = (mutate) =>
      edit((account, habit) => {
        mutate(account, habit);
        const item = habitItem(habit, account, app.today);
        if (item.amount) addAmount(account, item, 0, app.context());
      });
    return {
      'habit-day': (data) => markDay(app, data),
      moment: ({ moment }) => choose((_account, habit) => setHabitMoment(habit, moment)),
      weekday: ({ value }) => edit((_account, habit) => toggleHabitWeekday(habit, Number(value))),
      kind: ({ value }) => editTarget((_account, habit) => setHabitKind(habit, value)),
      unit: ({ value }) =>
        edit((_account, habit) => {
          habit.unit = value;
        }),
      target: ({ value }) =>
        editTarget((account, habit) => stepHabitTarget(habit, Number(value), account.settings.prefs.waterGoalMl)),
      notice: ({ value }) => setNotice(app, value, choose),
      async pause() {
        await close();
        const undo = app.change((draft) =>
          pauseHabit(
            draft.habits.find((habit) => habit.id === id),
            app.today,
          ),
        );
        app.drawSmoothly();
        app.say('Pausado. Volta quando você quiser.', undo);
      },
    };
  },

  changes: (app, { choose }) => ({
    notice: ({ value }) => value && setNotice(app, value, choose),
  }),
};

async function setNotice(app, value, choose) {
  const settings = await chooseNotice(app, value);
  if (!settings) return;
  choose((account, habit) => {
    Object.assign(account.settings.prefs, settings);
    setHabitNotice(habit, value);
  });
}
