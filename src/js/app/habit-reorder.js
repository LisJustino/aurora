import { HABIT_MOMENT_KEYS } from '../features/habits/model.js';
import { saveActiveHomeMode } from './core.js';
import { registerDragSort } from './drag-sort.js';
import { commit } from './persistence.js';
import { S, settingsView, updateSettingsDraft } from './state.js';

// Semana no céu: soltar numa linha de outro grupo muda o momento do hábito.
function applyGridOrder(id, target, others) {
  const active = S.habits.filter((habit) => (habit.status || 'active') === 'active');
  const moved = active.find((habit) => habit.id === id);
  if (!moved) return;
  const oldMoment = moved.moment || '';
  const reordered = active.filter((habit) => habit !== moved);
  const clamped = Math.max(0, Math.min(reordered.length, target));
  reordered.splice(clamped, 0, moved);
  const anchor = others[clamped] || others[clamped - 1];
  const moment = anchor?.closest('[data-moment]')?.dataset.moment || '';
  const newMoment = anchor ? (HABIT_MOMENT_KEYS.includes(moment) ? moment : '') : oldMoment;
  if (reordered.every((habit, index) => habit === active[index]) && newMoment === oldMoment) return;
  moved.moment = newMoment;
  let next = 0;
  S.habits = S.habits.map((habit) => ((habit.status || 'active') === 'active' ? reordered[next++] : habit));
  commit('habits');
  requestAnimationFrame(() => document.querySelector(`.habit-grid-row .habit-drag-handle[data-id="${id}"]`)?.focus());
}

// Semana no céu: as setas do teclado movem o hábito entre os ativos da grade.
function moveGridHabit(id, dir) {
  const active = S.habits.filter((habit) => (habit.status || 'active') === 'active');
  const at = active.findIndex((habit) => habit.id === id);
  const other = active[at + dir];
  if (at < 0 || !other) return;
  const i = S.habits.indexOf(active[at]);
  const j = S.habits.indexOf(other);
  [S.habits[i], S.habits[j]] = [S.habits[j], S.habits[i]];
  commit('habits');
  requestAnimationFrame(() => document.querySelector(`.habit-grid-row .habit-drag-handle[data-id="${id}"]`)?.focus());
}

export function registerHabitReorder() {
  registerDragSort({
    start: (target) => {
      const handle = target.closest('.habit-drag-handle, .home-drag-handle');
      if (!handle) return null;
      const isHome = handle.classList.contains('home-drag-handle');
      const row = handle.closest(isHome ? '.home-layout-item' : '.habit-grid-row');
      if (!row) return null;
      const rows = isHome
        ? [...row.parentElement.children]
        : [...row.closest('.habit-grid').querySelectorAll('.habit-grid-row')];
      return {
        handle,
        row,
        rows,
        kind: isHome ? 'home' : 'grid',
        id: isHome ? handle.dataset.homeBlock : handle.dataset.id,
      };
    },
    onDrop: ({ kind, id, target, others }) => {
      if (kind === 'home') applyHomeOrder(id, target);
      else applyGridOrder(id, target, others);
    },
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    const handle = event.target instanceof Element ? event.target.closest('.habit-grid-row .habit-drag-handle') : null;
    if (!handle) return;
    event.preventDefault();
    moveGridHabit(handle.dataset.id, event.key === 'ArrowUp' ? -1 : 1);
  });
}

// "Arrumar o Início": arrastar um bloco pela alça muda a ordem (as setas continuam para teclado e leitor de tela).
function applyHomeOrder(id, target) {
  const current = settingsView().prefs.homeLayout.order;
  const fixed = current.filter((block) => block === 'quick');
  const movable = current.filter((block) => block !== 'quick');
  const from = movable.indexOf(id);
  if (from < 0) return;
  const next = movable.filter((block) => block !== id);
  next.splice(target, 0, id);
  if (next.every((block, index) => block === movable[index])) return;
  updateSettingsDraft((settings) => {
    settings.prefs.homeLayout.order = [...fixed, ...next];
    saveActiveHomeMode(settings);
  });
  requestAnimationFrame(() => document.querySelector(`.home-drag-handle[data-home-block="${id}"]`)?.focus());
}
