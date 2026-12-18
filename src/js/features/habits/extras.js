// Hábitos: anotação do dia, desafio com fim e "dias sem" para os hábitos de evitar.
// Funções puras: não gravam nada e não dependem da tela.
import { addDays, isDay } from '../../utils/dates.js';
import { habitCreatedOn } from './dates.js';

export const HABIT_NOTE_MAX = 140;
export const HABIT_NOTES_MAX = 2000;
export const HABIT_CHALLENGE_LENGTHS = Object.freeze([7, 21, 30, 66, 100]);
export const HABIT_CHALLENGE_MAX_DAYS = 365;
export const HABIT_SLIPS_MAX = 2000;

const daysBetween = (from, to) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 864e5);

// --- Anotação do dia ---------------------------------------------------------
export function isValidHabitNotes(value) {
  return (
    value === undefined ||
    (Array.isArray(value) &&
      value.length <= HABIT_NOTES_MAX &&
      new Set(value.map((note) => note?.day)).size === value.length &&
      value.every(
        (note) =>
          note &&
          typeof note === 'object' &&
          !Array.isArray(note) &&
          isDay(note.day) &&
          typeof note.text === 'string' &&
          note.text.trim().length > 0 &&
          note.text.length <= HABIT_NOTE_MAX,
      ))
  );
}

export function habitNoteFor(habit, day) {
  return (habit?.notes || []).find((note) => note.day === day)?.text || '';
}

// Grava (ou apaga, com texto vazio) a anotação de um dia. Devolve a lista nova, em ordem de data.
export function withHabitNote(notes, day, text) {
  const clean = String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, HABIT_NOTE_MAX);
  const rest = (notes || []).filter((note) => note.day !== day);
  return (clean ? [...rest, { day, text: clean }] : rest).sort((a, b) => a.day.localeCompare(b.day));
}

export function recentHabitNotes(habit, limit = 5) {
  return [...(habit?.notes || [])].sort((a, b) => b.day.localeCompare(a.day)).slice(0, limit);
}

// --- Desafio com fim --------------------------------------------------------
export function isValidHabitChallenge(value) {
  if (value === undefined) return true;
  return (
    Boolean(value) &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    isDay(value.start) &&
    Number.isInteger(value.days) &&
    value.days >= 2 &&
    value.days <= HABIT_CHALLENGE_MAX_DAYS
  );
}

export function newHabitChallenge(days, start) {
  const length = Number(days);
  if (!Number.isInteger(length) || length < 2 || length > HABIT_CHALLENGE_MAX_DAYS || !isDay(start)) return null;
  return { start, days: length };
}

// { day: 12, total: 30, end: '2026-12-30', ended: false, done: 9 } ou null sem desafio.
// day passa de total depois do fim; ended diz que o último dia já passou.
export function habitChallenge(habit, today) {
  const challenge = habit?.challenge;
  if (!isValidHabitChallenge(challenge) || !challenge) return null;
  const end = addDays(challenge.start, challenge.days - 1);
  const day = Math.max(1, daysBetween(challenge.start, today) + 1);
  const done = (habit.completions || []).filter((date) => date >= challenge.start && date <= end).length;
  return { day: Math.min(day, challenge.days), total: challenge.days, end, ended: today > end, done };
}

// --- "Dias sem" nos hábitos de evitar -----------------------------------------
export function isValidHabitSlips(value) {
  return (
    value === undefined ||
    (Array.isArray(value) &&
      value.length <= HABIT_SLIPS_MAX &&
      value.every(isDay) &&
      new Set(value).size === value.length)
  );
}

// Conta os dias desde a última recaída (ou desde o começo do hábito), sem apagar nada do histórico.
// { current, best, since } — current conta hoje quando hoje não teve recaída.
export function habitAvoidRun(habit, today) {
  const slips = [...new Set(habit?.slips || [])].filter((day) => day <= today).sort();
  const created = habitCreatedOn(habit) || [...(habit?.completions || [])].sort()[0] || today;
  const start = created > today ? today : created;
  let best = 0;
  let from = start;
  for (const slip of slips) {
    if (slip < from) continue;
    best = Math.max(best, daysBetween(from, slip));
    from = addDays(slip, 1);
  }
  const current = from > today ? 0 : daysBetween(from, today) + 1;
  return { current, best: Math.max(best, current), since: from > today ? today : from };
}

// Marca ou desmarca a recaída de um dia. Marcar tira o "consegui evitar" daquele dia.
export function toggleHabitSlip(habit, day) {
  const slips = new Set(habit.slips || []);
  if (slips.has(day)) slips.delete(day);
  else {
    slips.add(day);
    habit.completions = (habit.completions || []).filter((date) => date !== day);
  }
  if (slips.size) habit.slips = [...slips].sort();
  else delete habit.slips;
  return slips.has(day);
}
