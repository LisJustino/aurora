// O que dá para mudar num hábito: momento, dias, meta e aviso. Nome e apagar são de `item.js`.
import { dateLabel, hourLabel, joinWords, momentLabel, quantity } from '../../features/day/labels.js';
import { addAmount } from '../../features/day/resolve.js';
import { habitItem } from '../../features/day/describe.js';
import { isAvoid } from '../../features/habits/days.js';
import {
  HABIT_NAME_LENGTH,
  HABIT_UNITS,
  habitNotices,
  pauseHabit,
  removeHabit,
  renameHabit,
  setHabitChallenge,
  setHabitKind,
  setHabitMoment,
  setHabitNote,
  stepHabitTarget,
  toggleHabitNotice,
  toggleHabitWeekday,
} from '../../features/habits/edit-habit.js';
import {
  HABIT_CHALLENGE_LENGTHS,
  HABIT_NOTE_MAX,
  habitChallenge,
  habitNoteFor,
  recentHabitNotes,
} from '../../features/habits/extras.js';
import { habitKind, isWaterHabit } from '../../features/habits/model.js';
import { normalizeReminders } from '../../features/reminders/plan.js';
import { chip, iconButton, option, pickerChip, selectRow } from '../../ui/controls.js';
import { habitMonth } from '../../ui/habit.js';
import { DIAS } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { dayMarks, habitColor, initialOf, lastDays, markDay } from '../screens/habits.js';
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

/** Dá para ligar mais de uma hora, então as opções ficam à vista. */
const noticeContent = (app, times) =>
  h`<div class="chips" role="group" aria-label="Avisos">${[...new Set([...NOTICE_TIMES, ...times])]
    .sort()
    .map((time) =>
      chip({ title: timeLabel(time), selected: times.includes(time), data: { action: 'notice', value: time } }),
    )}${pickerChip({ type: 'time', name: 'notice', title: 'Outra hora' })}</div>${
    !times.length && h`<p class="form-text">${noticeHint(app)}</p>`
  }`;

function challengeLabel(challenge) {
  if (!challenge) return 'Nenhum';
  return challenge.ended
    ? `Terminou, ${challenge.done} de ${challenge.total}`
    : `Dia ${challenge.day} de ${challenge.total}`;
}

function challengeContent(habit, challenge) {
  const lengths = [...new Set([...HABIT_CHALLENGE_LENGTHS, ...(challenge ? [challenge.total] : [])])];
  return h`${selectRow({
    label: 'Desafio',
    hideLabel: true,
    selected: challenge?.total || 0,
    options: [[0, 'Nenhum'], ...lengths.sort((a, b) => a - b).map((days) => [days, `${days} dias`])],
    pick: 'challenge',
  })}${
    challenge &&
    h`<p class="form-text">${isAvoid(habit) ? '' : `${challenge.done} feitos. `}${
      challenge.ended ? 'Terminou' : 'Vai até'
    } ${challenge.ended ? 'em ' : ''}${dateLabel(challenge.end)}.</p>`
  }`;
}

function noteContent(app, habit) {
  const past = recentHabitNotes(habit).filter(({ day }) => day !== app.today);
  return h`<textarea class="form-control" name="habit-note" rows="2" maxlength="${HABIT_NOTE_MAX}" aria-label="Anotação de hoje"
    placeholder="Como foi hoje?">${habitNoteFor(habit, app.today)}</textarea>${past.map(
      ({ day, text }) => h`<p class="form-text"><b>${dateLabel(day)}</b> ${text}</p>`,
    )}`;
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
    return h`<h3 class="sheet-label">Últimas quatro semanas</h3>${habitMonth(
      `Cumprido em ${count} dos últimos ${FOUR_WEEKS} dias`,
      lastDays(app.today, 7).map((day) => ({ initial: initialOf(day) })),
      days,
      habitColor(app.account, habit),
    )}<p class="form-text">${
      isAvoid(habit)
        ? 'Teve uma recaída? Toque no dia. A contagem recomeça, e o que passou continua aqui.'
        : 'Toque num dia que passou para marcar ou desmarcar.'
    }</p>`;
  },

  rows(app, item, habit, row) {
    const notices = normalizeReminders(app.account.settings.prefs.reminders).on ? habitNotices(habit) : [];
    const challenge = habitChallenge(habit, app.today);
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
        title: 'Avisos',
        icon: 'alarm',
        value: notices.length > 3 ? `${notices.length} por dia` : joinWords(notices.map(timeLabel)) || 'Sem aviso',
        content: () => noticeContent(app, notices),
      }),
      row('challenge', {
        title: 'Desafio',
        icon: 'calendar-check',
        value: challengeLabel(challenge),
        content: () => challengeContent(habit, challenge),
      }),
      row('note', {
        title: 'Anotação de hoje',
        icon: 'chat-square-text',
        value: habitNoteFor(habit, app.today) ? 'Escrita' : 'Nenhuma',
        content: () => noteContent(app, habit),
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
      notice: ({ value }) => toggleNotice(app, value, edit),
      challenge: ({ value }) => choose((_account, habit) => setHabitChallenge(habit, Number(value), app.today)),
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

  changes: (app, { edit }) => ({
    notice: ({ value }) => value && toggleNotice(app, value, edit),
    'habit-note': ({ value }) => edit((_account, habit) => setHabitNote(habit, app.today, value)),
  }),
};

async function toggleNotice(app, time, edit) {
  const wasOn = normalizeReminders(app.account.settings.prefs.reminders).on;
  const settings = await chooseNotice(app, time);
  if (!settings) return;
  edit((account, habit) => {
    Object.assign(account.settings.prefs, settings);
    // Com os lembretes desligados, a hora aparecia desligada: o toque é para ligar.
    if (wasOn || !habitNotices(habit).includes(time)) toggleHabitNotice(habit, time);
  });
}
