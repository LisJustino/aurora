import { addDays, isDay, isoDay, MESES_L } from '../../utils/dates.js';
import { habitStartedOnOrBefore } from '../habits/dates.js';
import { focusIds } from './day-focus.js';
import { routineStreak } from './routines.js';

const WEEKDAY_NAMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const completedOn = (task) =>
  typeof task.doneAt === 'string' && Number.isFinite(Date.parse(task.doneAt)) ? isoDay(task.doneAt) : task.dueDate;

// Primeiro e último dia de um mês ("AAAA-MM") ou de um ano ("AAAA").
export function periodRange(kind, key) {
  if (kind === 'year') return { from: `${key}-01-01`, to: `${key}-12-31` };
  const [year, month] = key.split('-').map(Number);
  const last = new Date(year, month, 0).getDate();
  return { from: `${key}-01`, to: `${key}-${String(last).padStart(2, '0')}` };
}

export function periodTitle(kind, key) {
  if (kind === 'year') return key;
  const [year, month] = key.split('-').map(Number);
  return `${MESES_L[month - 1]} de ${year}`;
}

export function shiftPeriod(kind, key, step) {
  if (kind === 'year') return String(Number(key) + step);
  const [year, month] = key.split('-').map(Number);
  const date = new Date(year, month - 1 + step, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function daysBetween(from, to) {
  const days = [];
  for (let day = from; day <= to && days.length < 370; day = addDays(day, 1)) days.push(day);
  return days;
}

// Revisão do mês ou do ano: o que foi concluído, o que ficou, hábitos, as 3 do dia, rotinas e conquistas.
export function periodReview({
  kind = 'month',
  key,
  today,
  tasks = [],
  habits = [],
  isHabitComplete = (habit, day) => habit.completions.includes(day),
  isHabitSkipped = () => false,
  dayFocus = {},
  routines = [],
  routineLog = {},
  annualGoals = [],
}) {
  const { from, to } = periodRange(kind, key);
  const end = to < today ? to : today;
  const elapsed = from <= today ? daysBetween(from, end) : [];
  const own = tasks.filter((task) => !String(task.groupId || '').startsWith('google-calendar:') && !task.list);
  const done = own.filter(
    (task) => task.done && isDay(completedOn(task)) && completedOn(task) >= from && completedOn(task) <= end,
  );
  const leftOpen = own.filter(
    (task) => !task.done && isDay(task.dueDate) && task.dueDate >= from && task.dueDate <= end && task.dueDate < today,
  );
  const byWeekday = Array(7).fill(0);
  done.forEach((task) => (byWeekday[new Date(`${completedOn(task)}T12:00:00`).getDay()] += 1));
  const bestWeekday = done.length ? byWeekday.indexOf(Math.max(...byWeekday)) : null;
  const byMonth = Array(12).fill(0);
  if (kind === 'year') done.forEach((task) => (byMonth[Number(completedOn(task).slice(5, 7)) - 1] += 1));
  const bestMonth = kind === 'year' && done.length ? byMonth.indexOf(Math.max(...byMonth)) : null;
  const focusTime = done.reduce(
    (sum, task) => sum + (Number.isSafeInteger(task.focusSeconds) ? task.focusSeconds : 0),
    0,
  );

  const activeHabits = habits.filter((habit) => (habit.status || 'active') !== 'archived');
  const habitRows = activeHabits
    .map((habit) => {
      const scheduled = elapsed.filter(
        (day) =>
          habitStartedOnOrBefore(habit, day) &&
          habit.days.includes(new Date(`${day}T12:00:00`).getDay()) &&
          !isHabitSkipped(habit, day),
      );
      const completed = scheduled.filter((day) => isHabitComplete(habit, day)).length;
      return {
        habit,
        scheduled: scheduled.length,
        completed,
        pct: scheduled.length ? Math.round((completed / scheduled.length) * 100) : null,
      };
    })
    .filter((row) => row.scheduled > 0)
    .sort((a, b) => b.pct - a.pct);
  const habitTotals = habitRows.reduce((sum, row) => ({ s: sum.s + row.scheduled, c: sum.c + row.completed }), {
    s: 0,
    c: 0,
  });

  const byId = new Map(tasks.map((task) => [task.id, task]));
  let focusDays = 0;
  let focusKept = 0;
  for (const day of elapsed) {
    const ids = focusIds(dayFocus, day);
    if (!ids.length) continue;
    focusDays += 1;
    if (ids.every((id) => byId.get(id)?.done)) focusKept += 1;
  }
  const routineRows = routines
    .map((routine) => ({ routine, ...routineStreak(routine, routineLog, elapsed) }))
    .filter((row) => row.scheduled > 0);

  const goals = annualGoals.map((goal) => ({ goal, done: goal.done === true }));
  return {
    kind,
    key,
    from,
    to,
    started: from <= today,
    ended: to < today,
    done,
    leftOpen: leftOpen.sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    highPriorityDone: done.filter((task) => task.priority === 'high').length,
    bestWeekday: bestWeekday === null ? '' : WEEKDAY_NAMES[bestWeekday],
    byMonth,
    bestMonth: bestMonth === null ? '' : MESES_L[bestMonth],
    focusMinutes: Math.round(focusTime / 60),
    habits: habitRows,
    habitPct: habitTotals.s ? Math.round((habitTotals.c / habitTotals.s) * 100) : null,
    focusDays,
    focusKept,
    routines: routineRows,
    goals,
    goalsDone: goals.filter((item) => item.done).length,
  };
}
