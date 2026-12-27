// @ts-check
// Criar, mudar, pausar e apagar um hábito. As funções alteram o que recebem; quem chama passa uma cópia.
import { capitalize } from '../day/labels.js';
import { newId } from '../../utils/ids.js';
import { moveToTrash } from '../trash/move.js';
import { HABIT_NOTES_MAX, newHabitChallenge, withHabitNote } from './extras.js';
import {
  createSuggestedHabits,
  habitKind,
  isHabitReminderTime,
  isWaterHabit,
  pauseHabitRecord,
  resumeHabitRecord,
} from './model.js';
import { waterGoalForHabit } from './water-goal.js';

export const HABIT_NAME_LENGTH = 60;
export const HABIT_UNITS = ['copos', 'páginas', 'minutos', 'km', 'vezes'];
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const FIRST_TARGET = 10;
const MAX_TARGET = 9999;
const CUP = 250;
/** @type {[number, number]} */
const WATER_LIMITS = [500, 10000];
const MINUTES = new Set(['min', 'minutos']);
const MOMENT_AT_END = /\s(?:à |a |de |pela )?(manh[ãa]|tarde|noite)\s*$/i;
/** @type {[string, RegExp][]} */
const ICONS = [
  ['droplet', /agua/],
  ['book', /\bler\b|leitura|livro|pagina|estud/],
  ['moon', /dormi|sono/],
  ['dumbbell', /caminh|corr|trein|academia|along|yoga/],
  ['pill', /remedio|vitamina/],
];

const plain = (text) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** "ler antes de dormir à noite" vira o nome e o momento do dia. */
export function readHabit(text) {
  const clean = text.replace(/\s+/g, ' ').trim();
  const match = clean.match(MOMENT_AT_END);
  const name = capitalize((match ? clean.slice(0, match.index) : clean).trim()).slice(0, HABIT_NAME_LENGTH);
  return { name, moment: match ? plain(match[1]) : '' };
}

/** @returns {string} o id do hábito novo. Vazio se faltou o nome ou se já existe um igual */
export function addHabit(account, text, { now }) {
  const { name, moment } = readHabit(text);
  if (!name || account.habits.some((habit) => plain(habit.name) === plain(name))) return '';
  const icon = ICONS.find(([, words]) => words.test(plain(name)))?.[0] || 'heart';
  const habit = {
    id: newId(),
    name,
    days: EVERY_DAY,
    completions: [],
    createdAt: now.getTime(),
    status: 'active',
    icon,
    ...(moment ? { moment } : {}),
  };
  account.habits.push(isWaterHabit(habit) ? { ...habit, tracking: 'water' } : habit);
  return habit.id;
}

/** Uma ideia do catálogo. */
export function addSuggestion(account, id) {
  account.habits.push(...createSuggestedHabits([id], account.habits, newId));
}

export function renameHabit(habit, text) {
  const name = text.replace(/\s+/g, ' ').trim().slice(0, HABIT_NAME_LENGTH);
  if (!name) return;
  // O app reconhece o hábito de água pelo nome quando ele é antigo. Com outro nome, ele continua contando ml.
  if (isWaterHabit(habit)) habit.tracking = 'water';
  habit.name = name;
}

export function setHabitMoment(habit, moment) {
  if (moment) habit.moment = moment;
  else delete habit.moment;
}

/** Liga ou desliga um dia da semana. Sempre sobra um. */
export function toggleHabitWeekday(habit, weekday) {
  const days = habit.days.includes(weekday)
    ? habit.days.filter((day) => day !== weekday)
    : [...habit.days, weekday].sort();
  if (!days.length) return;
  habit.days = days;
  if (habit.restDays) habit.restDays = habit.restDays.filter((day) => days.includes(day));
  if (!habit.restDays?.length) delete habit.restDays;
}

/** @param {any} habit @param {'do' | 'count' | 'avoid'} kind */
export function setHabitKind(habit, kind) {
  if (kind === habitKind(habit)) return;
  if (kind === 'do') delete habit.kind;
  else habit.kind = kind;
  if (kind !== 'count') return;
  habit.target ||= FIRST_TARGET;
  habit.unit ||= HABIT_UNITS[1];
}

/** @param {number} value @param {[number, number]} limits */
const clamp = (value, [min, max]) => Math.min(max, Math.max(min, value));

/** Sobe ou desce a meta do dia. Água anda de 250 em 250 ml e minuto, de cinco em cinco. */
export function stepHabitTarget(habit, delta, waterGoalMl) {
  if (isWaterHabit(habit)) {
    habit.waterGoalMl = clamp(waterGoalForHabit(habit, waterGoalMl) + delta * CUP, WATER_LIMITS);
    return;
  }
  const step = MINUTES.has(habit.unit) ? 5 : 1;
  habit.target = clamp((habit.target || 1) + delta * step, [1, MAX_TARGET]);
}

export const MOST_NOTICES = 6;

/** As horas de aviso do hábito, da mais cedo para a mais tarde. @returns {string[]} */
export const habitNotices = (habit) =>
  [...new Set((habit.reminders || []).map(({ time }) => time).filter(isHabitReminderTime))].sort();

/** Liga o aviso daquela hora, ou desliga se já estava ligado. */
export function toggleHabitNotice(habit, time) {
  if (!isHabitReminderTime(time)) return;
  const times = habitNotices(habit);
  const next = times.includes(time) ? times.filter((other) => other !== time) : [...times, time].sort();
  if (next.length > MOST_NOTICES) return;
  if (next.length) habit.reminders = next.map((at) => ({ time: at }));
  else delete habit.reminders;
}

/** A anotação de um dia. Texto vazio apaga. */
export function setHabitNote(habit, day, text) {
  const notes = withHabitNote(habit.notes, day, text).slice(-HABIT_NOTES_MAX);
  if (notes.length) habit.notes = notes;
  else delete habit.notes;
}

/** Um desafio de tantos dias, a partir de hoje. Zero encerra. */
export function setHabitChallenge(habit, days, today) {
  const challenge = newHabitChallenge(days, today);
  if (challenge) habit.challenge = challenge;
  else delete habit.challenge;
}

export const pauseHabit = pauseHabitRecord;

/** Volta da pausa ou do arquivo do app anterior. */
export function resumeHabit(habit, today) {
  delete habit.pausedUntil;
  if (!resumeHabitRecord(habit, today)) habit.status = 'active';
}

export const removeHabit = (account, habit, now) =>
  moveToTrash(account, { label: `Hábito: ${habit.name}`, collection: 'habits', ids: [habit.id], now });
