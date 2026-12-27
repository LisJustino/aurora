import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sampleAccount } from '../src/js/app/sample-account.js';
import { accountReminders } from '../src/js/features/reminders/from-account.js';
import { amountChoices, habitDays, habitNote, toggleHabitDay } from '../src/js/features/habits/days.js';
import {
  addHabit,
  readHabit,
  removeHabit,
  renameHabit,
  resumeHabit,
  pauseHabit,
  setHabitKind,
  setHabitChallenge,
  setHabitNote,
  stepHabitTarget,
  toggleHabitNotice,
  toggleHabitWeekday,
} from '../src/js/features/habits/edit-habit.js';
import { waterMlForDay } from '../src/js/features/habits/water-goal.js';
import { isValidHabit } from '../src/js/features/habits/model.js';

const TODAY = '2026-12-23';
const context = { today: TODAY, now: new Date('2026-12-23T10:00:00') };
const open = () => sampleAccount(TODAY).account;
const find = (account, id) => account.habits.find((habit) => habit.id === id);
const shares = (account, id) => habitDays(find(account, id), account, TODAY, 7).map(({ share }) => share);

test('os sete dias terminam hoje, e a água mostra quanto falta', () => {
  assert.deepEqual(shares(open(), 'agua'), [0, 1, 0, 1, 1, 1, 5 / 8]);
  assert.equal(habitNote(find(open(), 'agua'), open(), TODAY), '1.250 de 2.000 ml');
  assert.equal(habitNote(find(open(), 'dormir'), open(), TODAY), '4 de 7');
});

test('marcar um dia esquecido vale para aquele dia, e tocar de novo desfaz', () => {
  const account = open();
  assert.equal(toggleHabitDay(account, 'dormir', '2026-12-21', context), true);
  assert.equal(shares(account, 'dormir')[4], 1);
  assert.equal(shares(account, 'dormir')[6], 0);
  assert.equal(toggleHabitDay(account, 'dormir', '2026-12-21', context), false);
  assert.equal(shares(account, 'dormir')[4], 0);
});

test('completar a água de um dia guarda a meta naquele dia', () => {
  const account = open();
  toggleHabitDay(account, 'agua', '2026-12-19', context);
  assert.equal(shares(account, 'agua')[2], 1);
  assert.equal(waterMlForDay(account.water, '2026-12-19'), 2000);
  assert.equal(shares(account, 'agua')[6], 5 / 8);
  toggleHabitDay(account, 'agua', '2026-12-19', context);
  assert.equal(shares(account, 'agua')[2], 0);
});

test('dia que não chegou e dia de antes do hábito não marcam', () => {
  const account = open();
  assert.equal(toggleHabitDay(account, 'ler', '2026-12-24', context), false);
  addHabit(account, 'alongar', context);
  const days = habitDays(account.habits.at(-1), account, TODAY, 3);
  assert.deepEqual(
    days.map(({ share }) => share),
    [null, null, 0],
  );
});

test('evitar: o dia vale sem fazer nada, e a recaída recomeça a conta', () => {
  const account = open();
  const habit = find(account, 'dormir');
  setHabitKind(habit, 'avoid');
  assert.equal(habitNote(habit, account, TODAY), '41 dias sem');
  assert.equal(toggleHabitDay(account, 'dormir', '2026-12-20', context), false);
  assert.equal(habitNote(habit, account, TODAY), '3 dias sem');
  assert.deepEqual(shares(account, 'dormir'), [1, 1, 1, 0, 1, 1, 1]);
});

test('o que se escreve vira nome e momento', () => {
  assert.deepEqual(readHabit('ler 10 minutos à noite'), {
    name: 'Ler 10 minutos',
    moment: 'noite',
  });
  assert.deepEqual(readHabit('caminhar de manhã'), {
    name: 'Caminhar',
    moment: 'manha',
  });
  const account = open();
  assert.equal(addHabit(account, 'beber agua', context), '');
  addHabit(account, '  caminhar   de manhã ', context);
  const created = account.habits.at(-1);
  assert.equal(created.icon, 'dumbbell');
  assert.ok(isValidHabit(created));
});

test('mudar o hábito nunca deixa um registro inválido', () => {
  const account = open();
  const habit = find(account, 'ler');
  setHabitKind(habit, 'count');
  stepHabitTarget(habit, -20);
  assert.equal(habit.target, 1);
  for (const weekday of [0, 1, 2, 3, 4, 5, 6]) toggleHabitWeekday(habit, weekday);
  assert.deepEqual(habit.days, [6]);
  toggleHabitNotice(habit, '20:30');
  toggleHabitNotice(habit, '08:00');
  toggleHabitNotice(habit, 'cedo');
  assert.deepEqual(habit.reminders, [{ time: '08:00' }, { time: '20:30' }]);
  toggleHabitNotice(habit, '20:30');
  assert.deepEqual(habit.reminders, [{ time: '08:00' }]);
  setHabitNote(habit, TODAY, '  Li no ônibus ');
  setHabitNote(habit, '2026-12-01', 'Começo');
  assert.deepEqual(habit.notes, [
    { day: '2026-12-01', text: 'Começo' },
    { day: TODAY, text: 'Li no ônibus' },
  ]);
  setHabitChallenge(habit, 30, TODAY);
  assert.deepEqual(habit.challenge, { start: TODAY, days: 30 });
  assert.ok(isValidHabit(habit));
  setHabitNote(habit, TODAY, '');
  setHabitNote(habit, '2026-12-01', '');
  setHabitChallenge(habit, 0, TODAY);
  assert.deepEqual([habit.notes, habit.challenge], [undefined, undefined]);
  assert.ok(isValidHabit(habit));
  const water = find(account, 'agua');
  renameHabit(water, 'Hidratar');
  stepHabitTarget(water, 1, 2000);
  assert.equal(water.waterGoalMl, 2250);
  assert.equal(habitNote(water, account, TODAY), '1.250 de 2.250 ml');
});

test('pausar, voltar e apagar', () => {
  const account = open();
  const habit = find(account, 'ler');
  pauseHabit(habit, TODAY);
  assert.equal(habit.status, 'paused');
  resumeHabit(habit, TODAY);
  assert.equal(habit.status, 'active');
  habit.status = 'archived';
  resumeHabit(habit, TODAY);
  assert.equal(habit.status, 'active');
  removeHabit(account, habit, context.now);
  assert.equal(find(account, 'ler'), undefined);
  assert.equal(account.settings.prefs.trash[0].records[0].collection, 'habits');
});

test('o aviso do hábito sai na hora dele, e some depois de feito', () => {
  const account = open();
  account.settings.prefs.reminders = {
    on: true,
    bills: false,
    tasks: false,
    habits: false,
    hide: false,
  };
  toggleHabitNotice(find(account, 'dormir'), '22:15');
  const plan = () => accountReminders(account, { now: context.now, cycleConsent: false });
  assert.equal(plan()[0].title, 'Dormir antes das 23h');
  assert.equal(plan()[0].day, TODAY);
  toggleHabitDay(account, 'dormir', TODAY, context);
  assert.equal(plan()[0].day, '2026-12-24');
});

test('os totais para escolher vão de zero à meta e incluem o que já foi', () => {
  assert.deepEqual(amountChoices(8, 5), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(amountChoices(30, 7), [0, 2, 4, 6, 7, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30]);
  assert.deepEqual(amountChoices(8, 11).slice(-2), [8, 11]);
  assert.ok(amountChoices(9999, 0).length <= 22);
});

test('todas as horas pedidas no hábito avisam, mesmo passando de três no dia', () => {
  const account = open();
  account.settings.prefs.reminders = { on: true, bills: false, tasks: false, habits: false, hide: false };
  for (const time of ['18:00', '19:00', '20:00', '21:00']) toggleHabitNotice(find(account, 'dormir'), time);
  const now = new Date(`${TODAY}T17:00:00`);
  const plan = accountReminders(account, { now, cycleConsent: false });
  assert.equal(plan.filter(({ day }) => day === TODAY).length, 4);
});
