import { CATEGORY_COLORS } from '../../features/finance/colors.js';
import { dayState } from '../../features/planning/calendar.js';
import { addGoal, GOAL_LIMITS, goalsByMonth, MONTH_NAMES, goalsOf, stepGoal } from '../../features/planning/goals.js';
import { canCloseYear, yearLimits, yearMonths } from '../../features/planning/year.js';
import { yearSuns } from '../../ui/calendar.js';
import { iconButton, periodNav } from '../../ui/controls.js';
import { goalRow } from '../../ui/goal.js';
import { block, emptyState } from '../../ui/lists.js';
import { yearPath } from '../../ui/year-path.js';
import { h } from '../../utils/dom.js';
import { hrefOf } from '../navigation.js';
import { openGoalSheet } from '../sheets/goal.js';
import { celebrateGoal } from '../sheets/milestone.js';
import { openYearIdeas } from '../sheets/year-ideas.js';
import { planHeader } from './plan-header.js';

const DECEMBER = '12';

const yearAfter = (year, delta) => String(Number(year) + delta);
const button = (title, action, value) =>
  h`<button class="btn btn-light btn-sm" type="button" data-action="${action}" data-value="${value}">${title}</button>`;

/** @param {import('../app.js').App} app */
export function yearScreen(app) {
  const thisYear = () => app.today.slice(0, 4);
  /** Sem escolha, o ano atual ou, no fim dele, o próximo que já tem algo. @type {string} */
  let chosen = '';

  function yearShown() {
    if (chosen) return chosen;
    const next = yearAfter(thisYear(), 1);
    const countIn = (year) => goalsOf(app.account, year, app.today).length;
    return !countIn(thisYear()) && countIn(next) ? next : thisYear();
  }

  const goalItem = (year) => (goal) =>
    goalRow({
      ...goal,
      data: { action: 'goal', id: goal.id },
      action:
        goal.canStep &&
        !goal.done &&
        year <= thisYear() &&
        iconButton({ title: `Mais um em ${goal.title}`, icon: 'plus-lg', data: { action: 'step-goal', id: goal.id } }),
    });

  const firstOpenMonth = (year) => (year > thisYear() ? 1 : year < thisYear() ? 13 : Number(app.today.slice(5, 7)));

  /** Mês que já passou só aparece se teve algo. */
  function timeline(year, goals) {
    const groups = goalsByMonth(goals);
    const goalsIn = (month) => groups.find((group) => group.month === month)?.goals.map(goalItem(year));
    const firstOpen = firstOpenMonth(year);
    const months = MONTH_NAMES.map((name, index) => {
      const month = index + 1;
      const found = goalsIn(month);
      return {
        name,
        color: CATEGORY_COLORS[index % CATEGORY_COLORS.length][0],
        goals: found,
        hint: !found && year === thisYear() && month === firstOpen && 'Nada marcado para este mês.',
        isOpen: month >= firstOpen,
      };
    }).filter(({ goals: found, isOpen }) => found || isOpen);
    const loose = goalsIn(0);
    return yearPath(loose ? [...months, { name: 'O ano todo', goals: loose }] : months);
  }

  function empty(year) {
    if (year < thisYear())
      return emptyState({ icon: 'flag', title: `Nada prometido em ${year}`, text: 'Esse ano já passou.' });
    return emptyState({
      icon: 'flag',
      title: `Nada prometido em ${year}`,
      text: 'O ano já está no fim. Diga o que você quer para o próximo.',
      actions: button(`Planejar ${yearAfter(year, 1)}`, 'year', yearAfter(year, 1)),
    });
  }

  function content(year, goals) {
    const isEnding = year === thisYear() && app.today.slice(5, 7) === DECEMBER;
    if (!goals.length && (year < thisYear() || isEnding)) return empty(year);
    return h`<div>${!goals.length && h`<p class="lead">Escreva aqui embaixo ou veja as ideias para começar ${year}.</p>`}${
      year >= thisYear() &&
      h`<div class="actions year-ideas"><button class="btn btn-light" type="button" data-action="ideas">Ver ideias</button></div>`
    }${timeline(year, goals)}</div>`;
  }

  function add(text) {
    let isAdded = false;
    app.change((draft) => {
      isAdded = addGoal(draft, yearShown(), text);
    });
    if (!isAdded) app.say(`São até ${GOAL_LIMITS.goals} por ano`);
    app.drawSmoothly();
    return isAdded;
  }

  return {
    draw() {
      const { account, today } = app;
      const year = yearShown();
      const { first, last } = yearLimits(account, today);
      const goals = goalsOf(account, year, today);
      const months = year > thisYear() ? [] : yearMonths(account, year, today);
      const nav = periodNav({
        title: year,
        previous: year > first && { action: 'year', value: yearAfter(year, -1) },
        next: year < last && { action: 'year', value: yearAfter(year, 1) },
      });
      return h`${planHeader('ano', nav, account.settings.prefs)}<div class="two-columns">${content(year, goals)}${
        months.some((share) => share !== null) &&
        block(
          'Como foi o ano',
          h`${yearSuns(months, dayState)}${
            canCloseYear(account, year, today) &&
            h`<div class="actions block-actions"><a class="btn btn-light" href="${hrefOf('virada')}" data-link>Fechar ${year}</a></div>`
          }`,
        )
      }</div>`;
    },
    capture: () =>
      yearShown() < thisYear() ? null : { placeholder: 'Ex.: viajar em julho', maxLength: GOAL_LIMITS.title, add },
    actions: {
      year({ value }) {
        chosen = value;
        app.draw();
      },
      ideas: () => openYearIdeas(app, yearShown(), firstOpenMonth(yearShown())),
      'step-goal'({ id }) {
        const year = yearShown();
        const undo = app.change((draft) => stepGoal(draft, year, id, 1));
        app.draw({ fresh: true });
        celebrateGoal(app, year, id, undo);
      },
      goal: ({ id }) => openGoalSheet(app, yearShown(), id),
    },
    /** @param {string} year */
    show(year) {
      chosen = year;
    },
  };
}
