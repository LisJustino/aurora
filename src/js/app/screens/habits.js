import { capitalize, relativeDay, weekdayName } from '../../features/day/labels.js';
import { habitDays, habitNote, isAvoid, toggleHabitDay } from '../../features/habits/days.js';
import { addHabit, HABIT_NAME_LENGTH, readHabit, resumeHabit } from '../../features/habits/edit-habit.js';
import { itemIcon } from '../../ui/icons.js';
import { habitCard } from '../../ui/habit.js';
import { DRAWINGS } from '../../ui/drawings.js';
import { openSun } from '../../ui/sky.js';
import { sun } from '../../ui/sun.js';
import { block, emptyState, list, listRow } from '../../ui/lists.js';
import { addDays } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { openHabitAmount } from '../sheets/habit-amount.js';
import { openHabitIdeas } from '../sheets/habit-ideas.js';
import { careHeader } from './care-header.js';

const WEEK = 7;
const HUES = ['blue', 'purple', 'green', 'pink', 'orange', 'teal', 'yellow', 'red'].map((name) => `var(--c-${name})`);
const FIRST_IDEAS = ['Beber água', 'Ler 10 minutos à noite', 'Caminhar de manhã', 'Dormir antes das 23h'];
const MOMENTS = { manha: 'De manhã', tarde: 'À tarde', noite: 'À noite' };

export const initialOf = (day) => weekdayName(day)[0].toUpperCase();
export const lastDays = (today, count) =>
  Array.from({ length: count }, (_, index) => addDays(today, index - count + 1));

const iconOf = (habit) => itemIcon({ kind: 'habit', icon: habit.icon });
const small = (title, action, id) =>
  h`<button class="btn btn-light btn-sm" type="button" data-action="${action}" data-id="${id}">${title}</button>`;

/**
 * O que um toque num dia faz. Hoje, com número, soma um ou, com `picks`, abre a escolha do total.
 * @param {import('../app.js').App} app @param {any} habit @param {number} count @param {{ picks?: boolean }} [options]
 */
export function dayMarks(app, habit, count, { picks = false } = {}) {
  const { account, today } = app;
  const key = `habit:${habit.id}`;
  return habitDays(habit, account, today, count).map(({ day, share }) => {
    const isToday = day === today;
    const label = `${habit.name}, ${relativeDay(day, today)}`;
    if (!isToday || isAvoid(habit)) return { share, label, data: { action: 'habit-day', id: habit.id, day } };
    const hasAmount = Boolean(app.itemOf(key).amount);
    if (hasAmount && picks)
      return { share, label: `Quanto foi hoje, ${habit.name}`, counts: true, data: { action: 'amount', id: habit.id } };
    const counts = hasAmount && share < 1;
    return {
      share,
      label: counts ? `Mais um, ${habit.name}` : label,
      counts,
      data: { action: counts ? 'add' : 'toggle', key },
    };
  });
}

/** Marca ou desmarca um dia, com desfazer. */
export function markDay(app, { id, day }) {
  const habit = app.account.habits.find((other) => other.id === id);
  let isDone = false;
  const undo = app.change((draft) => {
    isDone = toggleHabitDay(draft, id, day, app.context());
  });
  app.draw();
  if (isDone && app.account.settings.prefs.vibrationEnabled !== false) navigator.vibrate?.(12);
  const when = capitalize(relativeDay(day, app.today));
  const words = isAvoid(habit) ? ['sem recaída', 'com recaída'] : ['marcado', 'desmarcado'];
  app.say(`${when} ${words[isDone ? 0 : 1]}`, undo);
}

/** @param {import('../app.js').App} app */
export function habitsScreen(app) {
  function add(text) {
    let id = '';
    app.change((draft) => {
      id = addHabit(draft, text, app.context());
    });
    if (!id) app.say('Você já tem esse hábito');
    app.drawSmoothly();
    return Boolean(id);
  }

  /** Com tudo feito, o sol abre os raios. O movimento é só na hora em que a pessoa marca o último. */
  function welcome(active, fresh) {
    const done = active.filter((habit) => habitDays(habit, app.account, app.today, 1)[0].share === 1).length;
    const title = done === active.length ? 'Tudo feito hoje' : 'Um passo de cada vez';
    const note = done === active.length ? 'Você cuidou de você.' : `${done} de ${active.length} feitos hoje.`;
    const drawing = done === active.length ? openSun(done, { isStill: !fresh }) : sun(active.length, done, { fresh });
    return h`<header class="care-head"><div><h2 class="care-title">${title}</h2><p class="care-note">${note}</p></div>${drawing}</header>`;
  }

  // A cor segue o lugar do hábito na conta, que não muda quando ele é pausado.
  const colorOf = (habit) => HUES[app.account.habits.indexOf(habit) % HUES.length];

  const habitRow = (habit) => {
    const days = dayMarks(app, habit, WEEK, { picks: true });
    const initials = lastDays(app.today, WEEK).map((day) => (day === app.today ? 'hoje' : initialOf(day)));
    return h`<section class="habit" data-item="${habit.id}">${habitCard({
      color: colorOf(habit),
      head: h`<button class="habit-head" type="button" data-action="open" data-key="habit:${habit.id}">${iconOf(habit)}<span><b>${habit.name}</b><small>${habitNote(habit, app.account, app.today)}</small></span></button>`,
      days: days.map((day, index) => ({ ...day, initial: initials[index] })),
    })}</section>`;
  };

  const stoppedRow = (habit) =>
    listRow({
      title: habit.name,
      note: habit.status === 'archived' && 'Arquivado',
      lead: iconOf(habit),
      trail: small('Voltar', 'resume', habit.id),
    });

  return {
    draw({ fresh = false } = {}) {
      const { habits, settings } = app.account;
      const active = habits.filter(({ status = 'active' }) => status === 'active');
      const stopped = habits.filter(({ status = 'active' }) => status !== 'active');
      const ideas = h`<div class="actions block-actions"><button class="btn btn-light" type="button" data-action="ideas">Ver ideias</button></div>`;
      const paused = stopped.length > 0 && block('Pausados', list(stopped.map(stoppedRow)));
      return h`${careHeader('habitos', settings)}<div class="${active.length ? 'answer-columns has-rest habits' : 'narrow'}">${
        active.length
          ? h`<div>${welcome(active, fresh)}</div><div class="habit-table">${active.map(habitRow)}<p class="form-text habit-hint">Esqueceu de marcar? Toque no dia.</p></div><div>${ideas}${paused}</div>`
          : emptyState({
              drawing: DRAWINGS.habits,
              title: 'Comece com um só',
              text: 'É mais fácil manter um do que cinco. Escolha um ou escreva o seu aqui embaixo.',
              actions: h`${FIRST_IDEAS.map(
                (idea) =>
                  h`<button class="btn btn-light btn-sm" type="button" data-action="add-habit" data-value="${idea}">${idea}</button>`,
              )}<button class="btn btn-light btn-sm" type="button" data-action="ideas">Ver mais</button>`,
            })
      }${!active.length && paused}</div>`;
    },
    capture: () => ({
      button: 'Novo hábito',
      placeholder: 'Novo hábito',
      maxLength: HABIT_NAME_LENGTH + 20,
      preview: (text) => [MOMENTS[readHabit(text).moment]].filter(Boolean),
      add,
    }),
    actions: {
      'habit-day': (data) => markDay(app, data),
      amount: ({ id }) => openHabitAmount(app, id),
      'add-habit': ({ value }) => add(value),
      ideas: () => openHabitIdeas(app),
      resume({ id }) {
        const undo = app.change((draft) =>
          resumeHabit(
            draft.habits.find((habit) => habit.id === id),
            app.today,
          ),
        );
        app.drawSmoothly();
        app.say('De volta', undo);
      },
    },
  };
}
