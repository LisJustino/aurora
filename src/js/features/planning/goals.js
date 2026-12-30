// @ts-check
// O que se quer para o ano. Guardado nas preferências da conta:
//   annualPlans: { '2027': { intention, goals: [{ id, title, action, quarter, done, track?, icon? }] } }
// `track` diz como a meta anda: { kind: 'count' } soma de um em um; { kind: 'habit' } e { kind: 'finance-goal' }
// andam sozinhas. Sem ele, é cumprir ou não. As funções que mudam alteram a conta recebida.
import { isPlainObject } from '../../core/data-integrity.js';
import { brl } from '../../utils/currency.js';
import { newId } from '../../utils/ids.js';
import { linkedGoalProgressCents } from '../finance/calculations.js';
import { habitExpectedDays } from '../habits/insights.js';
import { isGoalIcon } from './goal-icons.js';

export const GOAL_LIMITS = Object.freeze({ title: 120, goals: 100 });
const MAX_ACTION = 280;
const MAX_INTENTION = 300;
const MAX_COUNT = 100000;
const HABIT_TARGETS = [100, 80, 60];
const QUARTERS = ['', 'q1', 'q2', 'q3', 'q4'];

/**
 * @typedef {object} Goal
 * @property {string} id
 * @property {string} title
 * @property {string} note "9 de 12 livros", "Cumprido"
 * @property {number} share de 0 a 1
 * @property {boolean} done
 * @property {boolean} canStep se o botão de mais faz sentido nela
 * @property {number} [month] de 1 a 12; zero quando não tem
 * @property {number} [current]
 * @property {number} [target]
 * @property {string} [unit]
 * @property {string} [icon] o desenho escolhido. Sem ele, vale o do nome
 * @property {string} [link] o que faz a meta andar sozinha
 */

const isText = (value, max) => typeof value === 'string' && value.length <= max;
const isFilled = (value, max) => isText(value, max) && value.trim() !== '';
const isWhole = (value, least, most) => Number.isInteger(value) && value >= least && value <= most;

/** @param {any} track */
export function isGoalTrack(track) {
  if (track === undefined) return true;
  if (track?.kind === 'habit') return isFilled(track.habitId, 200) && HABIT_TARGETS.includes(track.targetPct);
  if (track?.kind === 'count') return isWhole(track.target, 1, MAX_COUNT) && isWhole(track.current, 0, MAX_COUNT * 10);
  return track?.kind === 'finance-goal' && isFilled(track.goalId, 200);
}

const isGoal = (goal) =>
  isPlainObject(goal) &&
  isFilled(goal.id, 200) &&
  isFilled(goal.title, GOAL_LIMITS.title) &&
  isText(goal.action, MAX_ACTION) &&
  QUARTERS.includes(goal.quarter) &&
  typeof goal.done === 'boolean' &&
  isGoalTrack(goal.track);

const isPlan = ([year, plan]) =>
  /^(19|2\d)\d{2}$/.test(year) &&
  isPlainObject(plan) &&
  isText(plan.intention, MAX_INTENTION) &&
  Array.isArray(plan.goals) &&
  plan.goals.length <= GOAL_LIMITS.goals;

/** Só o que tem o formato certo. O resto continua guardado, mas não chega à tela. */
export const normalizeAnnualPlans = (value) =>
  Object.fromEntries(
    Object.entries(isPlainObject(value) ? value : {})
      .filter(isPlan)
      .map(([year, plan]) => [year, { ...plan, goals: plan.goals.filter(isGoal) }]),
  );

const plansOf = (account) => normalizeAnnualPlans(account.settings.prefs.annualPlans);
export const recordsOf = (account, year) => plansOf(account)[year]?.goals || [];

/** Os anos que têm alguma meta, do mais antigo para o mais novo. */
export const plannedYears = (account) =>
  Object.entries(plansOf(account)).flatMap(([year, plan]) => (plan.goals.length ? [year] : []));

const tidy = (text) =>
  String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
const AMOUNT = /(?<![\p{L}\d.,$])(?<!R\$\s?)(\d{1,6})\s?(\p{L}+)/giu;
const PER_PERIOD = /^[^,.]*?\s(?:por|ao|à|tod[oa]s?)\s+(?:os\s+|as\s+)?(?:dia|noite|semana|m[êe]s|manhã|tarde)/iu;
const NOT_COUNTED = /^(?:h|hs|min|reais|real|mil|de)$/i;
const isYear = (number) => number >= 1900 && number <= 2100;

/**
 * "ler 12 livros" é uma meta de 12 livros. Sem quantidade para somar no ano, `target` é zero.
 * @param {string} text
 */
export function readGoal(text) {
  const written = tidy(text).slice(0, GOAL_LIMITS.title);
  const title = written.charAt(0).toLocaleUpperCase('pt-BR') + written.slice(1);
  for (const match of title.matchAll(AMOUNT)) {
    const target = Number(match[1]);
    const rest = title.slice(Number(match.index) + match[1].length);
    if (target && !isYear(target) && !NOT_COUNTED.test(match[2]) && !PER_PERIOD.test(rest))
      return { title, target, unit: match[2] };
  }
  return { title, target: 0, unit: '' };
}

/** "9 de 12 livros". @param {{ current?: number, target?: number, unit?: string }} goal */
export const goalCount = ({ current, target, unit }) => `${current} de ${target}${unit ? ` ${unit}` : ''}`;

/** @returns {Goal} */
function countGoal(goal) {
  const { current, target } = goal.track;
  const read = readGoal(goal.title);
  const unit = read.target === target ? read.unit : '';
  const done = goal.done || current >= target;
  const note = done ? 'Cumprido' : goalCount({ current, target, unit });
  const share = done ? 1 : current / target;
  return { id: goal.id, title: goal.title, note, share, done, canStep: true, current, target, unit };
}

/** @returns {Goal} */
function habitGoal(goal, { habits }, year, today) {
  const base = { id: goal.id, title: goal.title, canStep: false };
  const habit = habits.find(({ id }) => id === goal.track.habitId);
  if (!habit) return { ...base, note: 'O hábito não existe mais', share: goal.done ? 1 : 0, done: goal.done };
  const last = `${year}-12-31`;
  const made = new Set(habit.completions);
  const from = `${year}-01-01`;
  const days = today < from ? [] : habitExpectedDays(habit, from, today < last ? today : last);
  // Hoje só entra na conta depois de feito.
  const closed = days.filter((day) => day !== today || made.has(day));
  const count = closed.filter((day) => made.has(day)).length;
  const share = closed.length ? Math.min(1, (count * 100) / (closed.length * goal.track.targetPct)) : 0;
  const done = goal.done || (today > last && share === 1);
  return { ...base, note: done ? 'Cumprido' : `${count} de ${closed.length} dias`, share, done };
}

/** @returns {Goal} */
function moneyGoal(goal, { finance }) {
  const base = { id: goal.id, title: goal.title, canStep: false };
  const target = finance.goals.find(({ id }) => id === goal.track.goalId);
  if (!target) return { ...base, note: 'O objetivo não existe mais', share: goal.done ? 1 : 0, done: goal.done };
  const saved = Math.max(0, linkedGoalProgressCents(target, finance.accounts, finance.tx) || 0);
  const share = target.targetCents ? Math.min(1, saved / target.targetCents) : 0;
  const done = goal.done || share === 1;
  return { ...base, note: done ? 'Cumprido' : `${brl(saved)} de ${brl(target.targetCents || 0)}`, share, done };
}

/** @returns {Goal} */
function plainGoal({ id, title, action, done }) {
  return { id, title, note: done ? 'Cumprido' : action || 'Falta cumprir', share: done ? 1 : 0, done, canStep: true };
}

/**
 * @param {any} account
 * @param {string} year `AAAA`
 * @param {string} today
 * @returns {Goal[]}
 */
export const goalsOf = (account, year, today) =>
  recordsOf(account, year).map((goal) => {
    const common = { month: monthOf(goal.month), icon: goal.icon };
    if (goal.track?.kind === 'count') return { ...countGoal(goal), ...common };
    if (goal.track?.kind === 'habit') return { ...habitGoal(goal, account, year, today), ...common, link: 'habit' };
    if (goal.track) return { ...moneyGoal(goal, account), ...common, link: 'finance-goal' };
    return { ...plainGoal(goal), ...common };
  });

/** Acrescenta ao ano registros já prontos, até o limite. */
export function appendGoals(account, year, goals) {
  const { prefs } = account.settings;
  const plan = prefs.annualPlans?.[year] || { intention: '', goals: [] };
  const room = GOAL_LIMITS.goals - plan.goals.length;
  prefs.annualPlans = { ...prefs.annualPlans, [year]: { ...plan, goals: [...plan.goals, ...goals.slice(0, room)] } };
}

const trackFor = (target, current = 0) => (target ? { track: { kind: 'count', target, current } } : {});

export const MONTH_NAMES = Object.freeze([
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]);
const WRITTEN_MONTH = new RegExp(`(?<![\\p{L}])em (${MONTH_NAMES.join('|')})(?![\\p{L}])`, 'iu');

const monthOf = (value) => (isWhole(value, 1, 12) ? value : 0);
const writtenMonth = (title) => {
  const name = title.match(WRITTEN_MONTH)?.[1].toLocaleLowerCase('pt-BR');
  return MONTH_NAMES.findIndex((month) => month.toLocaleLowerCase('pt-BR') === name) + 1;
};

/** @param {string} text "viajar em julho" já entra em julho */
export function newGoal(text) {
  const { title, target } = readGoal(text);
  const month = writtenMonth(title);
  return { id: newId(), title, action: '', quarter: '', done: false, ...(month && { month }), ...trackFor(target) };
}

/** Zero tira a meta do mês. */
export function setGoalMonth(account, year, id, month) {
  const goal = findGoal(account, year, id);
  if (!goal) return;
  if (monthOf(month)) goal.month = month;
  else delete goal.month;
}

/** As metas de cada mês, na ordem do ano. As sem mês vêm no fim, no mês zero. @param {Goal[]} goals */
export const goalsByMonth = (goals) =>
  [...MONTH_NAMES.keys()]
    .map((index) => index + 1)
    .concat(0)
    .map((month) => ({
      month,
      name: MONTH_NAMES[month - 1] || 'O ano todo',
      goals: goals.filter((goal) => goal.month === month),
    }))
    .filter((group) => group.goals.length);

/** @returns {boolean} falso quando não havia o que guardar */
export function addGoal(account, year, text, month = 0, icon = '') {
  if (!tidy(text) || recordsOf(account, year).length >= GOAL_LIMITS.goals) return false;
  appendGoals(account, year, [
    { ...newGoal(text), ...(monthOf(month) && { month: monthOf(month) }), ...(isGoalIcon(icon) && { icon }) },
  ]);
  return true;
}

const findGoal = (account, year, id) =>
  account.settings.prefs.annualPlans?.[year]?.goals.find((goal) => goal.id === id);

/** Tocar no desenho já escolhido desfaz a escolha, e o nome volta a decidir. */
export function setGoalIcon(account, year, id, icon) {
  const goal = findGoal(account, year, id);
  if (!goal || !isGoalIcon(icon)) return;
  if (goal.icon === icon) delete goal.icon;
  else goal.icon = icon;
}

/** @param {any} account @param {string} year @param {string} id @param {number} delta */
export function stepGoal(account, year, id, delta) {
  const goal = findGoal(account, year, id);
  if (!goal) return;
  if (!goal.track || delta < 0) goal.done = delta > 0;
  if (goal.track?.kind === 'count') goal.track.current = Math.max(0, goal.track.current + delta);
}

/** Muda o nome e, com ele, a quantidade. Quantidade que não estava no nome fica como está. */
export function renameGoal(account, year, id, text) {
  const goal = findGoal(account, year, id);
  if (!goal || !tidy(text)) return;
  const before = readGoal(goal.title);
  const next = readGoal(text);
  goal.title = next.title;
  if (goal.track && goal.track.kind !== 'count') return;
  if (next.target) Object.assign(goal, trackFor(next.target, goal.track?.current));
  else if (goal.track?.target === before.target) delete goal.track;
}

const DEFAULT_TARGET = 80;
/** Quanto do hábito precisa ser feito para a meta contar como cumprida. */
export const HABIT_SHARES = Object.freeze([
  [100, 'Todos os dias'],
  [80, 'Quase todos os dias'],
  [60, 'A maioria dos dias'],
]);

/** O que a meta pode acompanhar: `[valor, nome]`, com o valor no formato `tipo:id`. @returns {[string, string][]} */
export function goalLinks({ habits, finance, settings: { areas } }) {
  const active = areas.habits ? habits.filter(({ status = 'active' }) => status === 'active') : [];
  const goals = areas.finances ? finance.goals || [] : [];
  return [
    ...active.map(({ id, name }) => /** @type {[string, string]} */ ([`habit:${id}`, `Hábito: ${name}`])),
    ...goals.map(({ id, name }) => /** @type {[string, string]} */ ([`finance-goal:${id}`, `Objetivo: ${name}`])),
  ];
}

/** O que a meta acompanha agora, no formato de `goalLinks`. Vazio quando a pessoa marca. */
export const linkOf = ({ track }) =>
  track?.kind === 'habit'
    ? `habit:${track.habitId}`
    : track?.kind === 'finance-goal'
      ? `finance-goal:${track.goalId}`
      : '';

/** Liga a meta a um hábito ou objetivo, e ela anda sozinha. Vazio desliga. */
export function linkGoal(account, year, id, link) {
  const goal = findGoal(account, year, id);
  if (!goal || linkOf(goal) === link) return;
  const kind = link.split(':', 1)[0];
  const target = link.slice(kind.length + 1);
  delete goal.track;
  goal.done = false;
  if (kind === 'habit') goal.track = { kind, habitId: target, targetPct: DEFAULT_TARGET };
  else if (kind === 'finance-goal') goal.track = { kind, goalId: target };
  else Object.assign(goal, trackFor(readGoal(goal.title).target));
}

/** @param {any} account @param {string} year @param {string} id @param {number} percent um de `HABIT_SHARES` */
export function setGoalShare(account, year, id, percent) {
  const goal = findGoal(account, year, id);
  if (goal?.track?.kind === 'habit' && HABIT_TARGETS.includes(percent)) goal.track.targetPct = percent;
}

export function removeGoal(account, year, id) {
  const plan = account.settings.prefs.annualPlans?.[year];
  if (plan) plan.goals = plan.goals.filter((goal) => goal.id !== id);
}
