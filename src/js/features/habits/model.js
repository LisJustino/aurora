import { addDays, isDay, pk } from '../../utils/dates.js';
import { weekDays } from '../planning/week.js';
import { isPlainObject } from '../../core/data-integrity.js';

export const SUGGESTED_HABITS = [
  { id: 'water', name: 'Beber água', description: 'Acompanhe o volume registrado em Hábitos.', tracking: 'water' },
  { id: 'reading', name: 'Ler por 10 minutos', description: 'Reserve alguns minutos para a leitura.' },
  { id: 'movement', name: 'Movimentar o corpo', description: 'Inclua um momento de movimento na rotina.' },
  { id: 'pause', name: 'Fazer uma pausa', description: 'Faça uma pausa consciente durante o dia.' },
];

export function isValidHabit(habit) {
  return isPlainObject(habit)
    && typeof habit.id === 'string'
    && habit.id.trim().length > 0
    && typeof habit.name === 'string'
    && habit.name.trim().length > 0
    && habit.name.length <= 60
    && Array.isArray(habit.days)
    && habit.days.length > 0
    && habit.days.length <= 7
    && habit.days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6)
    && new Set(habit.days).size === habit.days.length
    && Array.isArray(habit.completions)
    && habit.completions.length <= 10000
    && habit.completions.every(isDay)
    && new Set(habit.completions).size === habit.completions.length
    && (habit.status === undefined || ['active', 'paused', 'archived'].includes(habit.status))
    && (habit.tracking === undefined || habit.tracking === 'water')
    && (habit.remind === undefined || (typeof habit.remind === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(habit.remind)));
}

export function createSuggestedHabits(selectedIds, existingHabits, createId) {
  const selected = new Set(Array.isArray(selectedIds) ? selectedIds : []);
  const existingNames = new Set(existingHabits.map((habit) => (
    habit.name.trim().toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  )));
  const existingWaterHabit = existingHabits.some((habit) => habit.tracking === 'water');
  return SUGGESTED_HABITS
    .filter((suggestion) => selected.has(suggestion.id))
    .filter((suggestion) => (
      !existingNames.has(suggestion.name.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
      && (suggestion.tracking !== 'water' || !existingWaterHabit)
    ))
    .map((suggestion) => ({
      id: createId(),
      name: suggestion.name,
      days: [0, 1, 2, 3, 4, 5, 6],
      completions: [],
      status: 'active',
      ...(suggestion.tracking ? { tracking: suggestion.tracking } : {}),
    }));
}

export function habitIsComplete(habit, day, waterTotal, waterGoal) {
  return habit.tracking === 'water'
    ? waterTotal >= waterGoal
    : habit.completions.includes(day);
}

export function normalizeHabits(value) {
  if (!Array.isArray(value)) return { records: [], rejectedCount: 1 };
  const records = [];
  const ids = new Set();
  let rejectedCount = 0;
  for (const habit of value) {
    if (!isValidHabit(habit) || ids.has(habit.id)) {
      rejectedCount++;
      continue;
    }
    ids.add(habit.id);
    records.push({ ...habit, status: habit.status || 'active' });
  }
  return { records, rejectedCount };
}

export function habitMonthDays(month, weekStart = 1) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return [];
  const [year, monthNumber] = month.split('-').map(Number);
  const first = new Date(year, monthNumber - 1, 1);
  const offset = (first.getDay() - (weekStart === 0 ? 0 : 1) + 7) % 7;
  const length = new Date(year, monthNumber, 0).getDate();
  return [
    ...Array(offset).fill(null),
    ...Array.from({ length }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`),
  ];
}

export function habitMonthStats(habit, month, today, isComplete = (day) => habit.completions.includes(day)) {
  const scheduled = habitMonthDays(month).filter((day) => (
    day && day <= today && habit.days.includes(pk(day).getDay())
  ));
  return {
    completed: scheduled.filter(isComplete).length,
    scheduled: scheduled.length,
  };
}

export function habitStats(habit, today, weekStart = 1, isComplete = (day) => habit.completions.includes(day)) {
  const week = weekDays(today, weekStart);
  const scheduled = week.filter((day) => habit.days.includes(pk(day).getDay()));
  const completedThisWeek = scheduled.filter(isComplete).length;
  let cursor = isComplete(today) ? today : addDays(today, -1);
  let streak = 0;
  for (let checked = 0; checked < 3660; checked++) {
    if (habit.days.includes(pk(cursor).getDay())) {
      if (!isComplete(cursor)) break;
      streak++;
    }
    cursor = addDays(cursor, -1);
  }
  return {
    completedThisWeek,
    scheduledThisWeek: scheduled.length,
    streak,
    week: week.map((day) => ({ day, completed: isComplete(day), scheduled: habit.days.includes(pk(day).getDay()) })),
  };
}
