// Revisão do Planejar: semana (a de sempre), mês ou ano.
import { h } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { today } from '../utils/dates.js';
import { habitIsSkipped } from '../features/habits/model.js';
import { periodReview, periodTitle } from '../features/planning/period-review.js';
import { shareCardModel } from '../features/planning/share-card.js';
import { normalizeRoutineLog, normalizeRoutines } from '../features/planning/routines.js';
import { plural } from './core.js';
import { habitCompletedFor } from './home.js';
import { weeklyReviewView } from './shell.js';
import { plannedTasks, S, ui } from './state.js';

export const REVIEW_KINDS = [
  ['semana', 'Semana'],
  ['month', 'Mês'],
  ['year', 'Ano'],
];

export const defaultReviewKey = (kind, day = today()) => (kind === 'year' ? day.slice(0, 4) : day.slice(0, 7));

function periodView(kind, key) {
  const day = today();
  const year = key.slice(0, 4);
  const review = periodReview({
    kind,
    key,
    today: day,
    tasks: plannedTasks(),
    habits: S.habits,
    isHabitComplete: (habit, date) => habitCompletedFor(habit, date),
    isHabitSkipped: (habit, date) => habitIsSkipped(habit, date, day),
    dayFocus: S.settings.prefs.dayFocus,
    routines: normalizeRoutines(S.settings.prefs.routines),
    routineLog: normalizeRoutineLog(S.settings.prefs.routineLog),
    annualGoals: S.settings.prefs.annualPlans?.[year]?.goals || [],
  });
  const title = periodTitle(kind, key);
  const label = kind === 'year' ? 'ano' : 'mês';
  const current = key === defaultReviewKey(kind, day);
  const nav = h`<div class="period-nav" role="group" aria-label="Escolher ${label}"><button type="button" class="ibtn"
    data-action="review-shift" data-v="-1" aria-label="${kind === 'year' ? 'Ano anterior' : 'Mês anterior'}">${icon(
      'chevLeft',
      20,
    )}</button><h2>${title.replace(/^./, (c) => c.toUpperCase())}</h2><button type="button" class="ibtn"
    data-action="review-shift" data-v="1" aria-label="${kind === 'year' ? 'Próximo ano' : 'Próximo mês'}"
    ${current ? 'disabled' : ''}>${icon('chevRight', 20)}</button></div>`;
  if (!review.started) return h`${nav}<p class="small muted" role="status">Esse ${label} ainda não começou.</p>`;
  const highlights = [
    [String(review.done.length), plural(review.done.length, 'tarefa feita', 'tarefas feitas')],
    review.habitPct === null ? null : [`${review.habitPct}%`, 'dos hábitos cumpridos'],
    review.focusDays ? [`${review.focusKept} de ${review.focusDays}`, 'dias com as 3 do dia feitas'] : null,
    review.goals.length ? [`${review.goalsDone} de ${review.goals.length}`, `conquistas de ${year}`] : null,
  ].filter(Boolean);
  const notes = [
    review.bestWeekday ? `Seu dia que mais rende é ${review.bestWeekday}.` : '',
    review.bestMonth ? `O mês com mais tarefas feitas foi ${review.bestMonth}.` : '',
    review.highPriorityDone
      ? `${review.highPriorityDone} ${plural(review.highPriorityDone, 'era', 'eram')} de prioridade alta.`
      : '',
    review.focusMinutes >= 5 ? `Você ficou ${review.focusMinutes} minutos em foco nas tarefas feitas.` : '',
  ].filter(Boolean);
  const maxMonth = Math.max(1, ...review.byMonth);
  return h`<div class="weekly-review period-review">${nav}
    <section class="weekly-review-highlights" aria-label="Destaques do ${label}">${highlights.map(
      ([value, text]) => h`<div class="weekly-highlight"><b>${value}</b><span>${text}</span></div>`,
    )}</section>
    ${notes.length ? h`<p class="period-notes">${notes.join(' ')}</p>` : ''}
    ${
      highlights.length
        ? h`<button type="button" class="btn sm" data-action="review-share"
          data-card="${JSON.stringify(shareCardModel({ title: title.replace(/^./, (c) => c.toUpperCase()), highlights }))}">${icon('upload', 15)}Compartilhar imagem</button>`
        : ''
    }
    ${
      kind === 'year' && review.done.length
        ? h`<section class="card period-months" aria-labelledby="period-months-title"><div class="head"><h3
            id="period-months-title">Tarefas feitas por mês</h3></div><ol class="period-bars">${review.byMonth.map(
              (
                count,
                index,
              ) => h`<li><span class="period-bar-label">${['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'][index]}</span><span
                class="period-bar" style="--w:${Math.round((count / maxMonth) * 100)}%"></span><span
                class="period-bar-value">${count}</span></li>`,
            )}</ol></section>`
        : ''
    }
    ${
      review.habits.length
        ? h`<section class="card" aria-labelledby="period-habits-title"><div class="head"><h3
            id="period-habits-title">Hábitos</h3></div><ul class="period-rows">${review.habits
              .slice(0, 8)
              .map(
                (row) => h`<li><span>${row.habit.name}</span><b>${row.completed} de ${row.scheduled}</b></li>`,
              )}</ul></section>`
        : ''
    }
    ${
      review.routines.length
        ? h`<section class="card" aria-labelledby="period-routines-title"><div class="head"><h3
            id="period-routines-title">Rotinas</h3></div><ul class="period-rows">${review.routines.map(
              (row) => h`<li><span>${row.routine.name}</span><b>${row.complete} de ${row.scheduled} dias</b></li>`,
            )}</ul></section>`
        : ''
    }
    <section class="card" aria-labelledby="period-open-title"><div class="head"><h3 id="period-open-title">Ficou para trás</h3>${
      review.leftOpen.length
        ? h`<button type="button" class="btn sm" data-action="tasks-reschedule-overdue" data-when="today">Mover para hoje</button>`
        : ''
    }</div>${
      review.leftOpen.length
        ? h`<ul class="period-rows">${review.leftOpen
            .slice(0, 8)
            .map(
              (task) =>
                h`<li><span>${task.title}</span><small>${task.dueDate.split('-').reverse().slice(0, 2).join('/')}</small></li>`,
            )}</ul>${
            review.leftOpen.length > 8 ? h`<p class="small muted">E mais ${review.leftOpen.length - 8}.</p>` : ''
          }`
        : h`<p class="small muted" role="status">Nada ficou para trás nesse ${label}.</p>`
    }</section>
  </div>`;
}

export function reviewView() {
  const kind = REVIEW_KINDS.some(([value]) => value === ui.reviewKind) ? ui.reviewKind : 'semana';
  const key = kind === 'semana' ? '' : ui.reviewKey || defaultReviewKey(kind);
  return h`<div class="review-kinds" role="group" aria-label="Período da revisão">${REVIEW_KINDS.map(
    ([value, label]) => h`<button type="button" class="chip" data-action="review-kind" data-v="${value}"
      aria-pressed="${String(kind === value)}">${label}</button>`,
  )}</div>${
    kind === 'semana'
      ? h`<button type="button" class="btn primary week-prep-open" data-action="week-prep-start">Preparar a semana</button>${weeklyReviewView()}`
      : periodView(kind, key)
  }`;
}
