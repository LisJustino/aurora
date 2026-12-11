import { HABIT_COLORS, SUGGESTED_HABITS } from './catalog.js';
export { HABIT_COLORS, SUGGESTED_HABITS } from './catalog.js';
import { addDays, dayDiff, isDay, pk } from '../../utils/dates.js';
import { weekDays } from '../planning/week.js';
import { isPlainObject } from '../../core/data-integrity.js';
import { estimateWaterGoal, isValidWaterGoalMl, normalizeWaterHabit } from './water-goal.js';
import { habitStartedOnOrBefore, isValidHabitCreatedAt } from './dates.js';

export const HABIT_ICONS = Object.freeze([
  ['droplet', 'Água'],
  ['book', 'Leitura'],
  ['dumbbell', 'Treino'],
  ['activity', 'Movimento'],
  ['bike', 'Pedalar'],
  ['leaf', 'Natureza'],
  ['apple', 'Alimentação'],
  ['meditate', 'Meditar'],
  ['moon', 'Dormir'],
  ['sun', 'Acordar'],
  ['bed', 'Descanso'],
  ['pencil', 'Escrever'],
  ['note', 'Diário'],
  ['pill', 'Remédio'],
  ['coffee', 'Pausa'],
  ['music', 'Música'],
  ['palette', 'Criar'],
  ['smile', 'Gratidão'],
  ['phoneOff', 'Menos tela'],
  ['heart', 'Autocuidado'],
  ['target', 'Foco'],
  ['home', 'Casa'],
  ['sparkles', 'Outro'],
  ['acne', 'Pele'],
  ['flower', 'Skincare'],
  ['hair', 'Cabelo'],
  ['shield', 'Proteção'],
  ['wind', 'Respiração'],
  ['egg', 'Nutrição'],
  ['utensils', 'Cozinhar'],
  ['blood', 'Ciclo'],
  ['spine', 'Postura'],
  ['stomach', 'Digestão'],
  ['calendarCheck', 'Rotina'],
  ['clock', 'Horário'],
  ['folder', 'Organização'],
  ['pie', 'Equilíbrio'],
  ['check', 'Concluir'],
  ['water', 'Hidratação'],
  ['candy', 'Lazer'],
  ['scale', 'Acompanhamento'],
  ['flag', 'Meta'],
  ['grid', 'Organizar'],
]);
export const HABIT_ICON_KEYS = Object.freeze(HABIT_ICONS.map(([key]) => key));
export const DEFAULT_HABIT_ICON = 'sparkles';
export const DEFAULT_HABIT_COLOR = HABIT_COLORS[0];

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const normalizeHabitText = (value) =>
  String(value ?? '')
    .trim()
    .toLocaleLowerCase('pt-BR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
export const isWaterHabit = (habit) =>
  habit?.tracking === 'water' || /^beber agua(?:\s|$)/.test(normalizeHabitText(habit?.name));
export const isWeightHabit = (habit) =>
  habit?.tracking === 'weight' || /^medir peso(?:\s|$)/.test(normalizeHabitText(habit?.name));
// Ajusta a meta dos hábitos de água ao peso informado. Devolve a nova meta em mL, ou null se nada mudou.
export function applyWeightToWaterHabits(habits, weightKg, age) {
  const estimate = estimateWaterGoal({ weightKg, age });
  if (!estimate) return null;
  let changed = false;
  for (const habit of habits) {
    if (!isWaterHabit(habit) || habit.waterGoalMl === estimate.ml) continue;
    habit.waterGoalMl = estimate.ml;
    changed = true;
  }
  return changed ? estimate.ml : null;
}
export const HABIT_ENTRY_TYPES = Object.freeze(['check', 'text', 'select']);
export function habitEntryType(habit) {
  return HABIT_ENTRY_TYPES.includes(habit?.entryType) ? habit.entryType : 'check';
}
export function habitEntryOptions(habit) {
  if (!Array.isArray(habit?.entryOptions)) return [];
  return [
    ...new Set(
      habit.entryOptions
        .filter((option) => typeof option === 'string')
        .map((option) => option.trim())
        .filter(Boolean),
    ),
  ].slice(0, 20);
}
export function habitEntryForDay(habit, day) {
  return habit?.entries?.find((entry) => entry.day === day)?.value ?? '';
}
export const habitIconKey = (habit) => (HABIT_ICON_KEYS.includes(habit?.icon) ? habit.icon : DEFAULT_HABIT_ICON);
export const habitColor = (habit) => (HEX_COLOR.test(habit?.color || '') ? habit.color : DEFAULT_HABIT_COLOR);

export const SUGGESTED_HABIT_CATEGORIES = Object.freeze([
  { id: 'personal-care', title: 'Cuidados pessoais' },
  { id: 'movement', title: 'Corpo e movimento' },
  { id: 'mind', title: 'Cuidados com a mente' },
  { id: 'food', title: 'Alimentação' },
  { id: 'routine', title: 'Rotina e casa' },
]);

export const SUGGESTED_HABIT_TAGS = Object.freeze([
  { id: 'quick', title: 'Poucos minutos' },
  { id: 'home', title: 'Em casa' },
  { id: 'no-equipment', title: 'Sem equipamento' },
  { id: 'outdoor', title: 'Ao ar livre' },
  { id: 'equipment', title: 'Com equipamento' },
]);

const SUGGESTED_HABIT_TAGGED_IDS = Object.freeze({
  quick: Object.freeze([
    'stretch',
    'reading',
    'meditate',
    'journal',
    'gratitude',
    'pause',
    'fruit',
    'weight',
    'active-break',
    'mobility',
    'check-in-with-yourself',
    'prepare-snack',
    'make-bed',
    'five-minute-tidy',
    'make-grocery-list',
    'clear-desk',
    'set-out-clothes',
    'keys-in-place',
    'wash-face',
    'use-floss',
    'care-for-hands',
    'apply-lip-balm',
    'pause-for-eye-rest',
    'walk-10-minutes',
    'stretch-neck-shoulders',
    'mindful-minute',
    'brain-dump',
    'name-your-feelings',
    'try-new-food',
    'review-weekly-priorities',
    'check-daily-budget',
    'open-curtains',
    'plan-snacks',
    'pack-a-lunch',
    'sunscreen',
    'connect',
    'walk-with-dog',
    'learn-language',
    'practice-instrument',
  ]),
  home: Object.freeze([
    'water',
    'weight',
    'skincare',
    'hair-care',
    'sleep',
    'medication',
    'reading',
    'meditate',
    'journal',
    'gratitude',
    'screens',
    'pause',
    'fruit',
    'cook',
    'meal-plan',
    'tidy',
    'morning-plan',
    'evening-routine',
    'dental-care',
    'creative-time',
    'mindful-meal',
    'prepare-snack',
    'make-bed',
    'review-calendar',
    'organize-bag',
    'care-for-plant',
    'five-minute-tidy',
    'prepare-for-bed',
    'check-in-with-yourself',
    'plan-rest',
    'study',
    'weekly-reflection',
    'screen-free-break',
    'try-new-recipe',
    'prepare-breakfast',
    'make-grocery-list',
    'clear-desk',
    'wash-dishes',
    'set-out-clothes',
    'keys-in-place',
    'organize-digital-files',
    'weekly-reset',
    'wash-face',
    'use-floss',
    'moisturize-skin',
    'care-for-hands',
    'apply-lip-balm',
    'pause-for-eye-rest',
    'check-posture',
    'yoga-at-home',
    'bodyweight-strength',
    'stretch-neck-shoulders',
    'practice-balance',
    'brain-dump',
    'focus-single-task',
    'mindful-minute',
    'screen-free-morning',
    'learn-something-new',
    'creative-writing',
    'listen-to-music',
    'name-your-feelings',
    'quiet-time',
    'prepare-lunch',
    'include-vegetable',
    'try-new-food',
    'sit-down-to-eat',
    'prep-ingredients',
    'make-a-simple-meal',
    'sort-laundry',
    'reset-kitchen',
    'review-weekly-priorities',
    'check-daily-budget',
    'charge-phone-away',
    'clear-inbox',
    'evening-room-reset',
    'take-out-trash',
    'prepare-workspace',
    'open-curtains',
    'plan-snacks',
    'pack-a-lunch',
    'connect',
    'learn-language',
    'practice-instrument',
  ]),
  'no-equipment': Object.freeze([
    'training',
    'stretch',
    'walk',
    'dance',
    'active-break',
    'mobility',
    'take-stairs',
    'play-outside',
    'walk-10-minutes',
    'yoga-at-home',
    'bodyweight-strength',
    'stretch-neck-shoulders',
    'move-after-meal',
    'practice-balance',
  ]),
  outdoor: Object.freeze(['cycle', 'walk-with-dog', 'play-a-sport', 'outdoor-movement']),
  equipment: Object.freeze(['gym', 'cycle', 'play-a-sport', 'practice-instrument']),
});

export function habitSuggestionTags(suggestion) {
  return SUGGESTED_HABIT_TAGS.filter(({ id }) => SUGGESTED_HABIT_TAGGED_IDS[id].includes(suggestion?.id));
}

export function featuredHabitSuggestions(suggestions, limit = 4) {
  const available = Array.isArray(suggestions) ? suggestions : [];
  const count = Number.isInteger(limit) ? Math.max(0, limit) : 4;
  const selected = [];
  const add = (suggestion) => {
    if (suggestion && selected.length < count && !selected.some(({ id }) => id === suggestion.id))
      selected.push(suggestion);
  };
  for (const id of ['water', 'stretch', 'reading', 'fruit']) {
    add(available.find((suggestion) => suggestion.id === id));
  }
  for (const category of SUGGESTED_HABIT_CATEGORIES) {
    if (selected.length >= count) break;
    if (selected.some((suggestion) => suggestion.category === category.id)) continue;
    add(available.find((suggestion) => suggestion.category === category.id));
  }
  for (const suggestion of available) add(suggestion);
  return selected;
}

export function remainingHabitSuggestions(habits, suggestions = SUGGESTED_HABITS) {
  const existingHabits = Array.isArray(habits) ? habits : [];
  const availableSuggestions = Array.isArray(suggestions) ? suggestions : [];
  const existingNames = new Set(existingHabits.map((habit) => normalizeHabitText(habit?.name)));
  const hasWaterHabit = existingHabits.some(isWaterHabit);
  return availableSuggestions.filter(
    (suggestion) =>
      !existingNames.has(normalizeHabitText(suggestion.name)) && !(suggestion.id === 'water' && hasWaterHabit),
  );
}

export function filterSuggestedHabits(suggestions, category = 'all', tag = 'all', query = '') {
  const search = normalizeHabitText(query);
  return (Array.isArray(suggestions) ? suggestions : []).filter((suggestion) => {
    if (category !== 'all' && suggestion.category !== category) return false;
    const tags = habitSuggestionTags(suggestion);
    if (tag !== 'all' && !tags.some((item) => item.id === tag)) return false;
    if (search && !normalizeHabitText(`${suggestion.name} ${suggestion.description}`).includes(search)) return false;
    return true;
  });
}

export function isValidHabit(habit) {
  return (
    isPlainObject(habit) &&
    typeof habit.id === 'string' &&
    habit.id.trim().length > 0 &&
    typeof habit.name === 'string' &&
    habit.name.trim().length > 0 &&
    habit.name.length <= 60 &&
    Array.isArray(habit.days) &&
    habit.days.length > 0 &&
    habit.days.length <= 7 &&
    habit.days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6) &&
    new Set(habit.days).size === habit.days.length &&
    Array.isArray(habit.completions) &&
    habit.completions.length <= 10000 &&
    habit.completions.every(isDay) &&
    new Set(habit.completions).size === habit.completions.length &&
    (habit.status === undefined || ['active', 'paused', 'archived'].includes(habit.status)) &&
    optionalDates(habit, 'skipped') &&
    (habit.pausedFrom === undefined || isDay(habit.pausedFrom)) &&
    optionalWeekdays(habit, 'pausedDays') &&
    (habit.tracking === undefined || ['water', 'weight'].includes(habit.tracking)) &&
    (habit.entryType === undefined || HABIT_ENTRY_TYPES.includes(habit.entryType)) &&
    (habit.entryOptions === undefined ||
      (Array.isArray(habit.entryOptions) &&
        habit.entryOptions.length <= 20 &&
        habit.entryOptions.every(
          (option) => typeof option === 'string' && option.trim().length > 0 && option.length <= 60,
        ))) &&
    (habit.entries === undefined ||
      (Array.isArray(habit.entries) &&
        habit.entries.length <= 10000 &&
        habit.entries.every(
          (entry) =>
            isPlainObject(entry) && isDay(entry.day) && typeof entry.value === 'string' && entry.value.length <= 500,
        ))) &&
    (habit.icon === undefined || (typeof habit.icon === 'string' && /^[A-Za-z]{2,20}$/.test(habit.icon))) &&
    (habit.color === undefined || (typeof habit.color === 'string' && HEX_COLOR.test(habit.color))) &&
    (habit.weeklyGoal === undefined ||
      (Number.isInteger(habit.weeklyGoal) && habit.weeklyGoal >= 1 && habit.weeklyGoal <= 7)) &&
    (habit.waterGoalMl === undefined || isValidWaterGoalMl(habit.waterGoalMl)) &&
    (habit.createdAt === undefined || isValidHabitCreatedAt(habit.createdAt))
  );
}

function optionalDates(habit, key) {
  return (
    habit[key] === undefined ||
    (Array.isArray(habit[key]) &&
      habit[key].length <= 10000 &&
      habit[key].every(isDay) &&
      new Set(habit[key]).size === habit[key].length)
  );
}

function optionalWeekdays(habit, key) {
  return (
    habit[key] === undefined ||
    (Array.isArray(habit[key]) &&
      habit[key].length > 0 &&
      habit[key].length <= 7 &&
      habit[key].every((day) => Number.isInteger(day) && day >= 0 && day <= 6) &&
      new Set(habit[key]).size === habit[key].length)
  );
}

export function habitIsSkipped(habit, day, today = day) {
  if (!isDay(day) || !isDay(today)) return false;
  return (
    (Array.isArray(habit.skipped) && habit.skipped.includes(day)) ||
    (habit.status === 'paused' &&
      isDay(habit.pausedFrom) &&
      day >= habit.pausedFrom &&
      day <= today &&
      (!Array.isArray(habit.pausedDays) || habit.pausedDays.includes(pk(day).getDay())))
  );
}

export function habitDayOverview(
  habits,
  day,
  completedFor = (habit, targetDay) => habitIsComplete(habit, targetDay),
  skippedFor = (habit, targetDay) => habitIsSkipped(habit, targetDay, day),
) {
  if (!isDay(day)) return { scheduled: [], completed: 0, planned: 0, skipped: 0 };
  const scheduled = (Array.isArray(habits) ? habits : []).filter(
    (habit) =>
      (habit.status || 'active') === 'active' &&
      habitStartedOnOrBefore(habit, day) &&
      habit.days.includes(pk(day).getDay()),
  );
  const skipped = scheduled.filter((habit) => skippedFor(habit, day));
  const skippedHabits = new Set(skipped);
  const eligible = scheduled.filter((habit) => !skippedHabits.has(habit));
  return {
    scheduled,
    completed: eligible.filter((habit) => completedFor(habit, day)).length,
    planned: eligible.length,
    skipped: skipped.length,
  };
}

export function createSuggestedHabits(selectedIds, existingHabits, createId) {
  const selected = new Set(Array.isArray(selectedIds) ? selectedIds : []);
  const existingNames = new Set(existingHabits.map((habit) => normalizeHabitText(habit.name)));
  const existingWaterHabit = existingHabits.some(isWaterHabit);
  return SUGGESTED_HABITS.filter((suggestion) => selected.has(suggestion.id))
    .filter(
      (suggestion) =>
        !existingNames.has(normalizeHabitText(suggestion.name)) && (suggestion.id !== 'water' || !existingWaterHabit),
    )
    .map((suggestion) => ({
      id: createId(),
      name: suggestion.name,
      days: [0, 1, 2, 3, 4, 5, 6],
      completions: [],
      createdAt: Date.now(),
      status: 'active',
      ...(suggestion.id === 'water' ? { tracking: 'water' } : {}),
      ...(suggestion.id === 'weight' ? { tracking: 'weight' } : {}),
      icon: suggestion.icon,
      color: suggestion.color,
    }));
}

export function habitIsComplete(habit, day) {
  return habit.completions.includes(day);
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
    const normalized = isWaterHabit(habit) ? normalizeWaterHabit(habit) : habit;
    records.push({ ...normalized, status: habit.status || 'active' });
  }
  return { records, rejectedCount };
}

export function habitWeekOverview(habits, day, weekStart, completedFor, skippedFor) {
  const days = weekDays(day, weekStart).filter((entry) => entry <= day);
  let planned = 0;
  let completed = 0;
  for (const habit of habits) {
    if ((habit.status || 'active') !== 'active') continue;
    for (const entry of days) {
      if (!habitStartedOnOrBefore(habit, entry) || !habit.days.includes(pk(entry).getDay()) || skippedFor(habit, entry))
        continue;
      planned += 1;
      if (completedFor(habit, entry)) completed += 1;
    }
  }
  return {
    completed,
    planned,
    paused: habits.filter((habit) => habit.status === 'paused'),
  };
}

export function habitWeekDailyProgress(habits, day, weekStart, completedFor, skippedFor) {
  return weekDays(day, weekStart).map((entry) => {
    const overview = habitDayOverview(habits, entry, completedFor, (habit, targetDay) =>
      skippedFor ? skippedFor(habit, targetDay) : habitIsSkipped(habit, targetDay, entry),
    );
    const completed = entry <= day ? overview.completed : 0;
    const progress = entry <= day && overview.planned ? completed / overview.planned : 0;
    return {
      day: entry,
      completed,
      planned: overview.planned,
      skipped: overview.skipped,
      progress,
      complete: overview.planned > 0 && progress === 1,
    };
  });
}

export function habitWeekReview(habits, day, weekStart, completedFor, skippedFor) {
  const days = weekDays(day, weekStart).filter((entry) => entry <= day);
  return habits
    .filter((habit) => (habit.status || 'active') === 'active')
    .map((habit) => {
      const scheduled = days.filter(
        (entry) =>
          habitStartedOnOrBefore(habit, entry) && habit.days.includes(pk(entry).getDay()) && !skippedFor(habit, entry),
      );
      const weeklyTarget = habitWeeklyTarget(habit);
      const completed = scheduled.filter((entry) => completedFor(habit, entry)).length;
      return {
        habit,
        completed,
        planned: scheduled.length,
        weeklyTarget,
        goalMet: weeklyTarget !== null && completed >= weeklyTarget,
      };
    });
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

export function habitMonthStats(
  habit,
  month,
  today,
  isComplete = (day) => habit.completions.includes(day),
  isSkipped = (day) => habitIsSkipped(habit, day, today),
) {
  const scheduled = habitMonthDays(month).filter(
    (day) =>
      day &&
      day <= today &&
      habitStartedOnOrBefore(habit, day) &&
      habit.days.includes(pk(day).getDay()) &&
      !isSkipped(day),
  );
  return {
    completed: scheduled.filter(isComplete).length,
    scheduled: scheduled.length,
  };
}

export function habitWeeklyTarget(habit) {
  return Number.isInteger(habit.weeklyGoal) && habit.weeklyGoal >= 1
    ? Math.min(habit.weeklyGoal, habit.days.length)
    : null;
}

function weeklyGoalStreak(habit, target, today, weekStart, isComplete, isSkipped) {
  let streak = 0;
  let reference = today;
  for (let index = 0; index < 520; index++) {
    const week = weekDays(reference, weekStart);
    if (!habitStartedOnOrBefore(habit, week[6])) break;
    const scheduled = week.filter(
      (day) =>
        day <= today && habitStartedOnOrBefore(habit, day) && habit.days.includes(pk(day).getDay()) && !isSkipped(day),
    );
    if (!scheduled.length) {
      reference = addDays(week[0], -1);
      continue;
    }
    const done = scheduled.filter(isComplete).length;
    if (done >= target) streak++;
    else if (index > 0) break;
    reference = addDays(week[0], -1);
  }
  return streak;
}

export function habitStats(
  habit,
  today,
  weekStart = 1,
  isComplete = (day) => habit.completions.includes(day),
  isSkipped = (day) => habitIsSkipped(habit, day, today),
) {
  const week = weekDays(today, weekStart);
  const scheduled = week.filter(
    (day) => habitStartedOnOrBefore(habit, day) && habit.days.includes(pk(day).getDay()) && !isSkipped(day),
  );
  const completedThisWeek = scheduled.filter(isComplete).length;
  const weeklyTarget = habitWeeklyTarget(habit);
  let cursor = isComplete(today) ? today : addDays(today, -1);
  if (isSkipped(today)) cursor = today;
  // Folga automática: um dia programado perdido por semana não quebra a sequência;
  // dois perdidos seguidos (ou um segundo na mesma semana) recomeçam. A folga só vale entre dias feitos.
  let streak = 0;
  const restDays = [];
  const restWeeks = new Set();
  let lastCounted = '';
  for (let checked = 0; checked < 3660; checked++) {
    if (!habitStartedOnOrBefore(habit, cursor)) break;
    if (isSkipped(cursor)) {
      cursor = addDays(cursor, -1);
      continue;
    }
    if (habit.days.includes(pk(cursor).getDay())) {
      if (isComplete(cursor)) {
        streak++;
        lastCounted = 'done';
      } else {
        const weekKey = weekDays(cursor, weekStart)[0];
        if (lastCounted !== 'done' || restWeeks.has(weekKey)) break;
        restWeeks.add(weekKey);
        restDays.push(cursor);
        lastCounted = 'rest';
      }
    }
    cursor = addDays(cursor, -1);
  }
  if (lastCounted === 'rest') restDays.pop();
  return {
    completedThisWeek,
    scheduledThisWeek: scheduled.length,
    weeklyTarget,
    goalMet: weeklyTarget !== null && completedThisWeek >= weeklyTarget,
    weeklyStreak:
      weeklyTarget === null ? null : weeklyGoalStreak(habit, weeklyTarget, today, weekStart, isComplete, isSkipped),
    streak,
    restDays,
    week: week.map((day) => ({
      day,
      completed: habitStartedOnOrBefore(habit, day) && isComplete(day),
      scheduled: habitStartedOnOrBefore(habit, day) && habit.days.includes(pk(day).getDay()),
      skipped: habitStartedOnOrBefore(habit, day) && isSkipped(day),
    })),
  };
}

export function pauseHabitRecord(habit, day) {
  if (!habit || !isDay(day) || (habit.status || 'active') !== 'active') return false;
  habit.status = 'paused';
  habit.pausedFrom = day;
  habit.pausedDays = [...habit.days];
  return true;
}

export function resumeHabitRecord(habit, day) {
  if (!habit || !isDay(day) || habit.status !== 'paused') return false;
  if (isDay(habit.pausedFrom)) {
    const pausedDays = new Set(habit.skipped || []);
    const scheduledDays = Array.isArray(habit.pausedDays) ? habit.pausedDays : habit.days;
    const pauseLength = Math.min(Math.max(dayDiff(day, habit.pausedFrom) + 1, 0), 10000);
    for (let offset = 0; offset < pauseLength; offset++) {
      const target = addDays(habit.pausedFrom, offset);
      if (
        scheduledDays.includes(pk(target).getDay()) &&
        !habit.completions.includes(target) &&
        (pausedDays.size < 10000 || pausedDays.has(target))
      )
        pausedDays.add(target);
    }
    habit.skipped = [...pausedDays].sort();
    delete habit.pausedFrom;
  }
  delete habit.pausedDays;
  habit.status = 'active';
  return true;
}

export function pauseAllActiveHabits(habits, day) {
  if (!Array.isArray(habits) || !isDay(day)) return 0;
  let count = 0;
  for (const habit of habits) {
    if (pauseHabitRecord(habit, day)) count++;
  }
  return count;
}

export function resumeAllPausedHabits(habits, day) {
  if (!Array.isArray(habits) || !isDay(day)) return 0;
  let count = 0;
  for (const habit of habits) {
    if (resumeHabitRecord(habit, day)) count++;
  }
  return count;
}

export const HABIT_TABS = [
  ['hoje', 'Hoje', 'check'],
  ['historico', 'Histórico', 'calendarCheck'],
  ['gerenciar', 'Gerenciar', 'sliders'],
];

// Marcos da sequência em forma de frase (sem pontos nem selos).
export function habitMilestone(streak) {
  if (streak === 100) return '100 dias seguidos. Isso já é parte de você.';
  if (streak === 30) return '30 dias seguidos. Um mês inteiro.';
  if (streak === 7) return '7 dias seguidos. Uma semana inteira.';
  return '';
}

// "Ontem virou folga. A próxima folga fica disponível na segunda."
export function habitRestNote(restDays, today, weekStart = 1) {
  const yesterday = addDays(today, -1);
  if (!restDays.includes(yesterday) && !restDays.includes(today)) return '';
  const next = weekDays(addDays(weekDays(today, weekStart)[0], 7), weekStart)[0];
  const name = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][pk(next).getDay()];
  return `${restDays.includes(today) ? 'Hoje' : 'Ontem'} virou folga. A próxima folga fica disponível ${pk(next).getDay() === 0 || pk(next).getDay() === 6 ? 'no' : 'na'} ${name}.`;
}

export const HABIT_PAUSE_REASONS = Object.freeze(['Viagem', 'Saúde', 'Outro']);

// A pausa acaba no dia seguinte ao "até quando": nesse dia os hábitos voltam sozinhos.
export function habitPauseEnded(pause, today) {
  return Boolean(pause && isDay(pause.until) && today > pause.until);
}
