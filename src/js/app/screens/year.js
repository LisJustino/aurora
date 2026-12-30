import { dayState } from '../../features/planning/calendar.js';
import { GOAL_ICONS, goalIcon } from '../../features/planning/goal-icons.js';
import { addGoal, GOAL_LIMITS, MONTH_NAMES, goalsOf, stepGoal } from '../../features/planning/goals.js';
import { canCloseYear, yearLimits, yearMonths } from '../../features/planning/year.js';
import { iconButton, periodNav } from '../../ui/controls.js';
import { goalRow } from '../../ui/goal.js';
import { block, emptyState } from '../../ui/lists.js';
import { yearGrid } from '../../ui/year-grid.js';
import { h } from '../../utils/dom.js';
import { hrefOf } from '../navigation.js';
import { openGoalSheet } from '../sheets/goal.js';
import { celebrateGoal } from '../sheets/milestone.js';
import { openYearIdeas } from '../sheets/year-ideas.js';
import { planHeader } from './plan-header.js';

const DECEMBER = '12';
const HUES = ['green', 'orange', 'purple', 'blue', 'pink', 'teal', 'red', 'yellow'].map((name) => `var(--c-${name})`);

const yearAfter = (year, delta) => String(Number(year) + delta);
const button = (title, action, value) =>
  h`<button class="btn btn-light btn-sm" type="button" data-action="${action}" data-value="${value}">${title}</button>`;

/** @param {import('../app.js').App} app */
export function yearScreen(app) {
  const thisYear = () => app.today.slice(0, 4);
  /** Sem escolha, o ano atual ou, no fim dele, o próximo que já tem algo. @type {string} */
  let chosen = '';
  /** O mês aberto. Zero é o primeiro que ainda dá para planejar. */
  let month = 0;

  function yearShown() {
    if (chosen) return chosen;
    const next = yearAfter(thisYear(), 1);
    const countIn = (year) => goalsOf(app.account, year, app.today).length;
    return !countIn(thisYear()) && countIn(next) ? next : thisYear();
  }

  const goalItem = (year, goals) => (goal) =>
    goalRow({
      ...goal,
      color: HUES[goals.indexOf(goal) % HUES.length],
      icon: goalIcon(goal),
      data: { action: 'goal', id: goal.id },
      action:
        goal.canStep &&
        !goal.done &&
        year <= thisYear() &&
        iconButton({ title: `Mais um em ${goal.title}`, icon: 'plus-lg', data: { action: 'step-goal', id: goal.id } }),
    });

  const firstOpenMonth = (year) => (year > thisYear() ? 1 : year < thisYear() ? 13 : Number(app.today.slice(5, 7)));

  /** O que é do ano todo e, embaixo, os doze meses com o que há no mês aberto. */
  function overview(year, goals) {
    const item = goalItem(year, goals);
    const selected = month || Math.min(12, firstOpenMonth(year));
    const past = year > thisYear() ? [] : yearMonths(app.account, year, app.today);
    const hasSuns = past.some((share) => share !== null);
    const months = MONTH_NAMES.map((name, index) => ({
      ...(hasSuns && {
        share: past[index],
        summary: past[index] === null ? 'sem registro' : dayState(past[index]),
      }),
      name,
      value: index + 1,
      isNow: year === thisYear() && index + 1 === firstOpenMonth(year),
      dots: goals
        .filter((goal) => goal.month === index + 1)
        .map((goal) => ({ color: HUES[goals.indexOf(goal) % HUES.length], done: Boolean(goal.done) })),
    }));
    const found = goals.filter((goal) => goal.month === selected);
    const loose = goals.filter((goal) => !goal.month);
    const isOpen = year >= thisYear();
    const reached = loose.filter(({ done }) => done).length;
    const name = MONTH_NAMES[selected - 1];
    return h`<div class="answer-columns"><div>${block(
      'O ano todo',
      loose.length ? loose.map(item) : h`<p class="block-empty">Nenhuma meta para o ano todo.</p>`,
      reached > 0 && `${reached} de ${loose.length} cumpridas`,
    )}</div><div>${block(
      'Mês a mês',
      h`${yearGrid(months, selected)}<div class="year-month" aria-live="polite">${
        found.length
          ? h`<h3>${name}</h3>${found.map(item)}`
          : h`<p class="muted">Nada marcado para ${name.toLowerCase()}.</p>`
      }</div>`,
    )}<div class="actions block-actions">${
      isOpen && h`<button class="btn btn-light" type="button" data-action="ideas">Ver ideias</button>`
    }${closing(year)}</div></div></div>`;
  }

  const closing = (year) =>
    canCloseYear(app.account, year, app.today) &&
    h`<a class="btn btn-light" href="${hrefOf('virada')}" data-link>Fechar ${year}</a>`;

  function empty(year) {
    if (year < thisYear())
      return emptyState({ icon: 'flag', title: `Nada prometido em ${year}`, text: 'Esse ano já passou.' });
    return emptyState({
      icon: 'flag',
      title: `Nada prometido em ${year}`,
      text: 'O ano já está no fim. Diga o que você quer para o próximo.',
      actions: h`${button(`Planejar ${yearAfter(year, 1)}`, 'year', yearAfter(year, 1))}${closing(year)}`,
    });
  }

  function content(year, goals) {
    const isEnding = year === thisYear() && app.today.slice(5, 7) === DECEMBER;
    if (!goals.length && (year < thisYear() || isEnding)) return empty(year);
    return h`<div>${!goals.length && h`<p class="lead">Escreva a primeira ou veja as ideias para começar ${year}.</p>`}${overview(year, goals)}</div>`;
  }

  function add(text, icon) {
    let isAdded = false;
    app.change((draft) => {
      isAdded = addGoal(draft, yearShown(), text, 0, icon);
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
      const nav = periodNav({
        title: year,
        previous: year > first && { action: 'year', value: yearAfter(year, -1) },
        next: year < last && { action: 'year', value: yearAfter(year, 1) },
      });
      return h`${planHeader('ano', nav, account.settings.prefs)}${content(year, goals)}`;
    },
    capture: () =>
      yearShown() < thisYear()
        ? null
        : {
            button: 'Nova meta',
            placeholder: 'Ex.: viajar em julho',
            maxLength: GOAL_LIMITS.title,
            add,
            icons: { label: 'Ícone da meta', all: GOAL_ICONS, suggest: (title) => goalIcon({ title }) },
          },
    actions: {
      year({ value }) {
        chosen = value;
        month = 0;
        app.draw();
      },
      month({ value }) {
        month = Number(value);
        app.draw();
      },
      ideas: () =>
        openYearIdeas(app, yearShown(), firstOpenMonth(yearShown()), (added) => {
          month = added;
        }),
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
      month = 0;
    },
  };
}
