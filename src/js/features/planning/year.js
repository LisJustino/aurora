// @ts-check
// O ano visto de longe: como foi cada mês, e o que vai para o próximo quando ele fecha.
import { addDays, dayDiff, isoDay, MESES_L, pad } from '../../utils/dates.js';
import { newId } from '../../utils/ids.js';
import { isDatedMoney, isListItem } from '../day/describe.js';
import { pastDayShare } from '../day/items.js';
import { joinWords } from '../day/labels.js';
import { isYearClosed, markYear } from '../day/reviews.js';
import { isAvoid } from '../habits/days.js';
import { habitBestStreak } from '../habits/insights.js';
import { isPaid, linkedGoalProgressCents } from '../finance/calculations.js';
import { appendGoals, goalsOf, newGoal, plannedYears, recordsOf } from './goals.js';

const MOST_MONTHS = 3;
/** Menos que uma semana ainda não é um hábito firme. */
const FIRM_STREAK = 7;
const YEARS_AHEAD = 5;

/** @param {string} year */
export const nextYear = (year) => String(Number(year) + 1);
const titleKey = (title) => title.toLocaleLowerCase('pt-BR');

/**
 * Do primeiro ano com metas até alguns anos à frente.
 * @returns {{ first: string, last: string }}
 */
export function yearLimits(account, today) {
  const year = today.slice(0, 4);
  const years = [year, ...plannedYears(account)].sort();
  const ahead = String(Number(year) + YEARS_AHEAD);
  return { first: years[0], last: years.at(-1) > ahead ? years.at(-1) : ahead };
}

/**
 * A média dos dias de cada mês, de 0 a 1. Nulo no mês sem nada marcado e no que ainda não chegou.
 * @returns {(number | null)[]}
 */
export function yearMonths(account, year, today) {
  return Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${pad(index + 1)}`;
    const shares = [];
    for (let day = `${month}-01`; day.startsWith(month) && day < today; day = addDays(day, 1))
      shares.push(pastDayShare(account, day));
    const marked = shares.filter((share) => share !== null);
    return marked.length ? marked.reduce((sum, share) => sum + share, 0) / marked.length : null;
  });
}

/** O dia de cada coisa resolvida: tarefa, hábito e conta fixa. */
function resolvedDays({ tasks, habits, finance, settings }) {
  return [
    ...tasks.filter((task) => task.done && !isListItem(task)).map((task) => isoDay(task.doneAt || task.dueDate || '')),
    ...(settings.areas.habits ? habits.flatMap((habit) => habit.completions) : []),
    ...(settings.areas.finances
      ? finance.tx.filter((tx) => tx.recId && isPaid(tx) && isDatedMoney(finance, tx)).map((tx) => tx.date)
      : []),
  ];
}

/** Os meses com o sol mais cheio. Quando quase todos empatam, vale o de média maior. */
function bestMonths(shares) {
  const known = shares.map((share, index) => ({ share: share || 0, index })).filter(({ share }) => share > 0);
  if (!known.length) return [];
  const bands = (share) => Math.round(share * 4);
  const most = Math.max(...known.map(({ share }) => share));
  const best = known.filter(({ share }) => bands(share) === bands(most));
  return (best.length > MOST_MONTHS ? best.filter(({ share }) => share === most).slice(0, 1) : best).map(
    ({ index }) => MESES_L[index],
  );
}

function savedIn({ finance, settings }) {
  if (!settings.areas.finances) return null;
  const goals = finance.goals
    .map((goal) => ({ name: goal.name, cents: linkedGoalProgressCents(goal, finance.accounts, finance.tx) || 0 }))
    .filter(({ cents }) => cents > 0);
  const cents = goals.reduce((sum, goal) => sum + goal.cents, 0);
  return cents ? { cents, names: joinWords(goals.map(({ name }) => name)) } : null;
}

/**
 * O ano em números. `perDay` conta a partir do primeiro dia com algo resolvido.
 * @param {any} account
 * @param {string} year
 * @param {string} today
 */
export function yearRecap(account, year, today) {
  const months = yearMonths(account, year, today);
  const days = resolvedDays(account)
    .filter((day) => day.startsWith(year) && day <= today)
    .sort();
  const last = today < `${year}-12-31` ? today : `${year}-12-31`;
  return {
    months,
    done: days.length,
    perDay: days.length ? Math.round(days.length / (dayDiff(last, days[0]) + 1)) : 0,
    best: bestMonths(months),
    saved: savedIn(account),
  };
}

/**
 * Quanto foi resolvido em cada dia, mês a mês, de 0 a 1. Nulo no dia sem nada marcado e no que ainda não chegou.
 * @returns {(number | null)[][]}
 */
export const yearDays = (account, year, today) =>
  Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${pad(index + 1)}`;
    const days = [];
    for (let day = `${month}-01`; day.startsWith(month); day = addDays(day, 1))
      days.push(day <= today ? pastDayShare(account, day) : null);
    return days;
  });

/** O hábito com mais dias seguidos dentro do ano. O de evitar fica de fora: ele se cumpre sem fazer nada. */
function firmestHabit({ habits, settings }, year, last) {
  if (!settings.areas.habits) return null;
  const [best] = habits
    .filter((habit) => !isAvoid(habit))
    .map((habit) => {
      const completions = habit.completions.filter((day) => day.startsWith(year));
      return {
        name: habit.name,
        isDaily: habit.days.length === 7,
        count: habitBestStreak({ ...habit, completions }, last),
      };
    })
    .sort((a, b) => b.count - a.count);
  return best?.count >= FIRM_STREAK ? best : null;
}

/** O ano para contar como história. `best` são as posições dos meses com mais sol. */
export function yearStory(account, year, today) {
  const last = today < `${year}-12-31` ? today : `${year}-12-31`;
  const { done, perDay, best, saved } = yearRecap(account, year, today);
  const days = yearDays(account, year, today);
  return {
    days,
    sunny: days.flat().filter(Boolean).length,
    best: best.map((name) => MESES_L.indexOf(name)),
    done,
    perDay,
    habit: firmestHabit(account, year, last),
    saved,
  };
}

/** De dezembro em diante, uma vez só. */
export const canCloseYear = (account, year, today) => today >= `${year}-12-01` && !isYearClosed(account, year);

/** @typedef {'again' | 'continue' | 'leave'} Carry do zero, de onde parou ou não levar */
/** @typedef {import('./goals.js').Goal} Goal */

// O que se faz de novo todo ano. O resto, como um curso, continua de onde parou.
const YEARLY = /^(?:livros?|m[êe]s|meses|viage(?:m|ns)|treinos?|corridas?)$/i;

/** O que parece mais certo para cada meta, antes de a pessoa escolher. @param {Goal} goal @returns {Carry} */
export function carryChoice({ done, unit = '', current = 0 }) {
  if (done) return 'leave';
  return !current || YEARLY.test(unit) ? 'again' : 'continue';
}

/** @param {Goal} goal @returns {{ value: Carry, title: string }[]} */
export function carryOptions({ done, current }) {
  if (done || !current)
    return [
      { value: 'again', title: done ? 'De novo' : 'Levar' },
      { value: 'leave', title: 'Não levar' },
    ];
  return [
    { value: 'again', title: 'Do zero' },
    { value: 'continue', title: 'Continuar' },
    { value: 'leave', title: 'Não levar' },
  ];
}

/** As metas que ainda não estão no próximo ano. */
export function goalsToCarry(account, year, today) {
  const already = recordsOf(account, nextYear(year)).map(({ title }) => titleKey(title));
  return goalsOf(account, year, today).filter(({ title }) => !already.includes(titleKey(title)));
}

/**
 * Fecha o ano e abre o próximo com o que foi escolhido. O ano fechado não muda.
 * @param {any} account
 * @param {string} year
 * @param {{ choices: Record<string, Carry>, added: string[] }} answers sem escolha, vale `carryChoice`
 * @param {string} today
 */
export function closeYear(account, year, { choices, added }, today) {
  const originals = new Map(recordsOf(account, year).map((goal) => [goal.id, goal]));
  const carried = goalsToCarry(account, year, today).flatMap((goal) => {
    const choice = choices[goal.id] || carryChoice(goal);
    if (choice === 'leave') return [];
    const copy = { ...structuredClone(originals.get(goal.id)), id: newId(), done: false };
    if (choice === 'again' && copy.track?.kind === 'count') copy.track.current = 0;
    return [copy];
  });
  appendGoals(account, nextYear(year), [...carried, ...added.map(newGoal)]);
  markYear(account, year, true);
}
