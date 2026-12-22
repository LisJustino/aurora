// "Preparar a semana": junta tarefas, hábitos, contas e ciclo para as telas e aplica tudo ao fechar a semana.
import { addDays, today } from '../utils/dates.js';
import { brl } from '../utils/currency.js';
import { habitIsSkipped } from '../features/habits/model.js';
import { compareCount } from '../features/planning/review-highlights.js';
import { weeklyReview } from '../features/planning/week.js';
import { renderWeekSuns, weekRangeLabel, weekStripDays } from '../features/planning/week-strip.js';
import { weekSpending } from '../features/planning/week-finance.js';
import {
  bestHabit,
  draftTasks,
  DROP,
  focusOptions,
  leftovers,
  moveSuggestion,
  normalizeWeekPlan,
  prepWeeks,
  showWeekInvite,
  SOMEDAY,
  suggestChoices,
  weekAgenda,
  weekdayName,
  weekMoneyRoom,
} from '../features/planning/week-prep.js';
import {
  billsNote,
  renderPrepDone,
  renderPrepFocus,
  renderPrepLeft,
  renderPrepNext,
  renderPrepPast,
  renderWeekInvite,
  untilNote,
} from '../features/planning/week-prep-view.js';
import { calendarAgenda, finSunData, upcomingDueItems } from './finance-view.js';
import { calendarEventsOn, ensureGoogleCalendarMonth } from './google-agenda.js';
import { habitCompletedFor } from './home.js';
import { createTrashRecord, moveRecordsToTrash } from './persistence-trash.js';
import { saveSlicesWithRollback, snapshotSlices } from './persistence.js';
import { nav, render } from './render.js';
import { mkTask, toast } from './samples-backup.js';
import { areaOn, vibrateFeedback } from './shell.js';
import { plannedTasks, S, ui } from './state.js';

const hidden = () => S.settings.prefs.financeValuesHidden === true;
const hasFinance = () => areaOn('finances') && S.finance.accounts.length > 0;
const habits = () => (areaOn('habits') ? S.habits : []);
const eventsOn = (day) => calendarEventsOn(day, { respectFilters: false });
const billsIn = (days) =>
  hasFinance() ? upcomingDueItems(days.at(-1)).filter((item) => item.date >= days[0] && item.date >= today()) : [];
const rangeText = (days) => weekRangeLabel(days.map((day) => ({ day })));

// Rascunho da semana em preparo. Outra semana (ou uma já fechada) começa um novo.
function draft() {
  const { next } = prepWeeks(today());
  if (ui.weekPrep?.weekOf !== next[0]) {
    const tasks = plannedTasks();
    ui.weekPrep = {
      weekOf: next[0],
      choices: suggestChoices(leftovers(tasks, today()).items, tasks, next, today()),
      moves: {},
      kept: [],
      openId: '',
      result: null,
    };
  }
  return ui.weekPrep;
}

function plannedWeek(state) {
  const { next } = prepWeeks(today());
  const months = [...new Set(next.map((day) => day.slice(0, 7)))];
  return weekAgenda({
    tasks: draftTasks(plannedTasks(), state),
    days: next,
    agenda: Object.assign({}, ...months.map((month) => calendarAgenda(month))),
    eventsOn,
  });
}

function pastModel() {
  const { past, until } = prepWeeks(today());
  const tasks = plannedTasks();
  const review = (day) =>
    weeklyReview(tasks, habits(), day, 1, habitCompletedFor, (habit, date) => habitIsSkipped(habit, date, today()));
  const done = review(until).tasks.completed;
  const open = tasks.filter((task) => !task.done && task.dueDate >= past[0] && task.dueDate <= until).length;
  const spending = hasFinance() ? weekSpending(S.finance.tx, past[0], until) : null;
  const diff = spending ? spending.current - spending.previous : 0;
  return {
    range: rangeText(past),
    suns: renderWeekSuns(weekStripDays({ tasks, anchor: past[0], today: today(), weekStart: 1 })),
    done,
    total: done + open,
    compare: compareCount(done, review(addDays(until, -7)).tasks.completed, 'tarefa', 'tarefas').replace(/\.$/, ''),
    habit: bestHabit(
      habits(),
      past.filter((day) => day <= until),
      habitCompletedFor,
      (habit, day) => habitIsSkipped(habit, day, today()),
    ),
    money: spending
      ? {
          title: `${hidden() ? '••••' : brl(spending.current)} gastos`,
          note:
            hidden() || !spending.hasPrevious
              ? ''
              : diff
                ? `${brl(Math.abs(diff))} a ${diff > 0 ? 'mais' : 'menos'} que na semana passada`
                : 'Igual à semana passada',
        }
      : null,
  };
}

function moneyModel() {
  if (!hasFinance()) return null;
  const sun = finSunData();
  const room = weekMoneyRoom({
    days: prepWeeks(today()).next,
    today: today(),
    monthEnd: sun.range.to,
    perDayCents: sun.perDay,
    over: sun.over,
  });
  if (!room) return null;
  if (room.over) return { title: 'Sem folga para gastar', note: 'O mês já passou do previsto em Finanças' };
  return { title: `${hidden() ? '••••' : brl(room.cents)} livres na semana`, note: untilNote(room.until) };
}

export function weekPrepView() {
  const state = draft();
  if (state.result) return renderPrepDone(state.result);
  const { next } = prepWeeks(today());
  if (ui.prepStep === 2)
    return renderPrepLeft({
      ...leftovers(plannedTasks(), today()),
      choices: state.choices,
      days: next.filter((day) => day >= today()),
      today: today(),
      openId: state.openId,
    });
  if (ui.prepStep === 3) {
    const week = plannedWeek(state);
    const carried = Object.keys(state.choices);
    return renderPrepNext({
      range: rangeText(next),
      week,
      suggestion: moveSuggestion(week, { today: today(), kept: state.kept, carried }),
    });
  }
  if (ui.prepStep === 4) {
    const options = focusOptions(plannedWeek(state).filter((item) => item.day >= today()));
    const current = normalizeWeekPlan(S.settings.prefs.weekPlan)?.taskId;
    const focus = options.find((task) => task.id === current) || options.find((task) => task.priority === 'high');
    return renderPrepFocus({ options, focusId: focus?.id || '', money: moneyModel() });
  }
  return renderPrepPast(pastModel());
}

// Convite de domingo em Hoje.
export function weekInvite() {
  if (!showWeekInvite(S.settings.prefs.weekPlan, today())) return '';
  const { next } = prepWeeks(today());
  const tasks = plannedTasks();
  const left = leftovers(tasks, today());
  return renderWeekInvite({
    late: left.items.length + left.rest,
    tasks: tasks.filter((task) => !task.done && next.includes(task.dueDate)).length,
    bills: billsIn(next).length,
  });
}

function go(step) {
  ui.planView = 'preparar';
  ui.prepStep = step;
  if (ui.route === 'planejar') render();
  else nav('planejar');
  requestAnimationFrame(() => document.getElementById('week-prep-title')?.focus({ preventScroll: true }));
}

function savePlan(change) {
  const snapshot = snapshotSlices(['settings']);
  S.settings.prefs.weekPlan = { ...normalizeWeekPlan(S.settings.prefs.weekPlan), ...change };
  return saveSlicesWithRollback(['settings'], snapshot, true, 'a sua escolha');
}

function firstLine(week) {
  const start = week.find((item) => item.day >= today() && (item.tasks.length || item.events.length));
  if (!start) return 'A semana está livre para o que aparecer.';
  const item = [...start.events, ...start.tasks].sort((a, b) => (a.time || '99').localeCompare(b.time || '99'))[0];
  return `${weekdayName(start.day)} começa com “${item.title}”.`;
}

// Fecha a semana de uma vez só: datas novas, tarefas soltas na Lixeira e o mais importante.
export function finishWeekPrep(focusValue, otherText) {
  const state = draft();
  const { next } = prepWeeks(today());
  const known = new Set(leftovers(plannedTasks(), today()).items.map((task) => task.id));
  const choices = Object.fromEntries(Object.entries(state.choices).filter(([id]) => known.has(id)));
  const applied = { choices, moves: state.moves };
  const dropped = S.tasks.filter((task) => choices[task.id] === DROP);
  const created = focusValue === 'outra' && otherText ? mkTask({ title: otherText }) : null;
  const focusId = created?.id || (focusValue === 'outra' ? '' : focusValue || '');
  const apply = () => {
    const gone = new Set(dropped.map((task) => task.id));
    const after = new Map(draftTasks(S.tasks, applied).map((task) => [task.id, task.dueDate || null]));
    S.tasks = S.tasks.filter((task) => !gone.has(task.id));
    for (const task of S.tasks) {
      const day = after.get(task.id);
      if (task.done || (task.dueDate || null) === day) continue;
      if (day) task.dueDate = day;
      else delete task.dueDate;
    }
    if (created) S.tasks.unshift(created);
    S.settings.prefs.weekPlan = { weekOf: next[0], status: 'done', taskId: focusId };
  };
  let saved;
  if (dropped.length) {
    const label = dropped.length === 1 ? `Tarefa: ${dropped[0].title}` : `Tarefas soltas (${dropped.length})`;
    const records = dropped.map((task) => createTrashRecord('tasks', task.id, S.tasks.indexOf(task), task));
    saved = Boolean(moveRecordsToTrash(label, records, ['tasks'], apply));
  } else {
    const snapshot = snapshotSlices(['tasks', 'settings']);
    apply();
    saved = saveSlicesWithRollback(['tasks', 'settings'], snapshot, false, 'a semana');
  }
  if (!saved) return render();
  const values = Object.values(choices);
  const bills = billsIn(next);
  const focus = S.tasks.find((task) => task.id === focusId);
  state.result = {
    first: firstLine(plannedWeek({})),
    focus: focus ? { title: focus.title, day: focus.dueDate || '' } : null,
    scheduled: values.filter((value) => ![SOMEDAY, DROP].includes(value)).length,
    someday: values.filter((value) => value === SOMEDAY).length,
    dropped: dropped.length,
    bills: {
      count: bills.length,
      note: bills.length ? billsNote(bills, hidden() ? '' : brl(bills.reduce((sum, item) => sum + item.cents, 0))) : '',
    },
  };
  vibrateFeedback('success');
  go(5);
}

export const WEEK_PREP_ACTIONS = {
  'week-prep-start': () => {
    ui.weekPrep = null;
    ensureGoogleCalendarMonth(prepWeeks(today()).next[0].slice(0, 7));
    go(1);
  },
  'week-prep-skip': () => {
    if (savePlan({ weekOf: prepWeeks(today()).next[0], status: 'skipped' }))
      toast('Tudo bem. Preparar a semana continua em Planejar, na aba Semana.', 'success');
  },
  'week-prep-go': (el) => go(Math.min(4, Math.max(1, Number(el.dataset.v) || 1))),
  'week-prep-close': () => nav('inicio'),
  'week-prep-days': (el) => {
    const state = draft();
    state.openId = state.openId === el.dataset.id ? '' : el.dataset.id;
    render();
  },
  'week-prep-choose': (el) => {
    const state = draft();
    const { next } = prepWeeks(today());
    if (![SOMEDAY, DROP, ...next].includes(el.dataset.v)) return;
    state.choices[el.dataset.id] = el.dataset.v;
    delete state.moves[el.dataset.id];
    state.openId = '';
    render();
  },
  'week-prep-move': (el) => {
    draft().moves[el.dataset.id] = el.dataset.v;
    render();
  },
  'week-prep-keep': (el) => {
    draft().kept.push(el.dataset.v);
    render();
  },
  'week-prep-week': () => {
    const { next } = prepWeeks(today());
    ui.planView = 'hoje';
    ui.planDay = next[0] > today() ? next[0] : '';
    render();
  },
  'week-prep-note': () => {
    ui.planView = 'historico';
    ui.reviewKind = 'semana';
    ui.reflectionEditing = true;
    render();
    requestAnimationFrame(() => document.getElementById('weekly-reflection-text')?.focus());
  },
};
