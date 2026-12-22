// Preparar a semana (revisão de domingo): regras puras. Nada muda nas tarefas até a pessoa fechar a semana;
// até lá as escolhas vivem num rascunho { choices, moves, kept, focusId, newFocus }.
import { addDays, dayDiff, isDay, weekStart } from '../../utils/dates.js';
import { habitStartedOnOrBefore } from '../habits/dates.js';

export const SOMEDAY = 'um-dia';
export const DROP = 'soltar';
const FULL_DAY = 4;
const OLD_DAYS = 28;
const LEFTOVER_LIMIT = 10;
const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

const weekdayOf = (day) => new Date(`${day}T12:00:00`).getDay();
export const weekdayName = (day) => WEEKDAYS[weekdayOf(day)];
const fromGoogle = (task) => String(task.groupId || '').startsWith('google-calendar:');
const isRepeating = (task) => Boolean((task.repeat && task.repeat !== 'none') || task.repeatRule);

// De quinta a domingo prepara a semana seguinte; de segunda a quarta ainda dá para arrumar a atual.
// `past` é a semana revista e `until` o último dia dela que já conta.
export function prepWeeks(today) {
  const monday = weekStart(today, 1);
  const early = [1, 2, 3].includes(weekdayOf(today));
  const next = early ? monday : addDays(monday, 7);
  const past = addDays(next, -7);
  const days = (first) => Array.from({ length: 7 }, (_, index) => addDays(first, index));
  return { next: days(next), past: days(past), until: early ? addDays(next, -1) : today };
}

export function normalizeWeekPlan(value) {
  if (!value || typeof value !== 'object' || !isDay(value.weekOf)) return null;
  return {
    weekOf: value.weekOf,
    status: value.status === 'skipped' ? 'skipped' : 'done',
    taskId: typeof value.taskId === 'string' ? value.taskId.slice(0, 200) : '',
  };
}

// O convite aparece só no domingo, até a pessoa preparar a semana ou dizer "Hoje não".
export const showWeekInvite = (plan, today) =>
  weekdayOf(today) === 0 && normalizeWeekPlan(plan)?.weekOf !== prepWeeks(today).next[0];

// O mais importante da semana fica no alto de Hoje até ficar pronto.
export function weekFocusTask(plan, tasks) {
  const id = normalizeWeekPlan(plan)?.taskId;
  return (id && tasks.find((task) => task.id === id && !task.done)) || null;
}

const byUrgency = (a, b) =>
  Number(b.priority === 'high') - Number(a.priority === 'high') || a.dueDate.localeCompare(b.dueDate);

export function leftovers(tasks, today) {
  const all = tasks
    .filter((task) => !task.done && isDay(task.dueDate) && task.dueDate < today && !fromGoogle(task))
    .sort(byUrgency);
  return { items: all.slice(0, LEFTOVER_LIMIT), rest: Math.max(0, all.length - LEFTOVER_LIMIT) };
}

export function lateLabel(day, today) {
  const days = dayDiff(today, day);
  if (days <= 1) return 'Atrasada desde ontem';
  if (days < 7) return `Atrasada desde ${weekdayName(day).toLowerCase()}`;
  const weeks = Math.floor(days / 7);
  return `Atrasada há ${weeks} ${weeks === 1 ? 'semana' : 'semanas'}`;
}

export const canDrop = (task) => !isRepeating(task);

// Sugestão inicial: cada atrasada no dia útil mais vazio. O que espera há um mês vai para "Sem data".
// "Soltar" nunca vem marcado: apagar é sempre escolha da pessoa.
export function suggestChoices(items, tasks, days, today) {
  const open = days.filter((day) => day >= today);
  const weekdays = open.filter((day) => ![0, 6].includes(weekdayOf(day)));
  const slots = weekdays.length ? weekdays : open;
  const load = new Map(slots.map((day) => [day, tasks.filter((task) => !task.done && task.dueDate === day).length]));
  const choices = {};
  for (const task of items) {
    if (dayDiff(today, task.dueDate) >= OLD_DAYS && !isRepeating(task)) {
      choices[task.id] = SOMEDAY;
      continue;
    }
    const day = slots.reduce((best, item) => (load.get(item) < load.get(best) ? item : best), slots[0]);
    load.set(day, load.get(day) + 1);
    choices[task.id] = day;
  }
  return choices;
}

// Tarefas como ficarão se a semana for fechada agora.
export function draftTasks(tasks, { choices = {}, moves = {} }) {
  return tasks
    .filter((task) => choices[task.id] !== DROP)
    .map((task) => {
      const target = moves[task.id] || choices[task.id];
      if (!target) return task;
      return { ...task, dueDate: target === SOMEDAY ? null : target };
    });
}

export function weekAgenda({ tasks, days, agenda = {}, eventsOn = () => [] }) {
  return days.map((day) => ({
    day,
    tasks: tasks
      .filter((task) => !task.done && task.dueDate === day && !fromGoogle(task))
      .sort((a, b) => (a.time || '99').localeCompare(b.time || '99') || byUrgency(a, b)),
    events: eventsOn(day),
    extras: agenda[day] || [],
  }));
}

// Dia cheio: a tarefa mais fácil de mudar (sem hora, sem prioridade e que não se repete) vai para o dia mais vazio.
export function moveSuggestion(week, { today, kept = [], carried = [] }) {
  const size = (item) => item.tasks.length + item.events.length;
  const full = week
    .filter((item) => item.day >= today && size(item) >= FULL_DAY && !kept.includes(item.day))
    .sort((a, b) => size(b) - size(a))[0];
  if (!full) return null;
  const movable = full.tasks.filter((task) => !task.time && task.priority !== 'high' && !isRepeating(task));
  const task = movable.find((item) => carried.includes(item.id)) || movable.at(-1);
  const others = week.filter((item) => item.day >= today && item !== full && size(item) <= size(full) - 2);
  const target = [...others].sort(
    (a, b) => size(a) - size(b) || Number(a.day < full.day) - Number(b.day < full.day) || a.day.localeCompare(b.day),
  )[0];
  return task && target ? { from: full.day, to: target.day, task } : null;
}

export const focusOptions = (week) =>
  week
    .flatMap((item) => item.tasks)
    .sort(byUrgency)
    .slice(0, 4);

export function bestHabit(habits, days, isDone, isSkipped) {
  const rows = habits
    .filter((habit) => (habit.status || 'active') === 'active')
    .map((habit) => {
      const due = days.filter(
        (day) => habitStartedOnOrBefore(habit, day) && habit.days.includes(weekdayOf(day)) && !isSkipped(habit, day),
      );
      return { name: habit.name, total: due.length, done: due.filter((day) => isDone(habit, day)).length };
    })
    .filter((row) => row.done);
  return rows.sort((a, b) => b.done / b.total - a.done / a.total || b.done - a.done)[0] || null;
}

// Quanto dá para gastar nos dias da semana que caem no mês de Finanças atual, no mesmo ritmo do Resumo.
export function weekMoneyRoom({ days, today, monthEnd, perDayCents, over }) {
  const counted = days.filter((day) => day >= today && day <= monthEnd);
  if (!counted.length) return null;
  return { cents: over ? 0 : perDayCents * counted.length, over, until: counted.length < 7 ? counted.at(-1) : '' };
}
