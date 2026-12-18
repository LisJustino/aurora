import { HABIT_MOMENT_KEYS } from '../features/habits/model.js';
import { saveActiveHomeMode } from './core.js';
import { commit } from './persistence.js';
import { S, settingsView, updateSettingsDraft } from './state.js';

const EDGE = 72;
const SCROLL_STEP = 14;
let drag = null;

/** Posição de destino: quantas das outras linhas ficam acima do ponteiro. */
function targetIndex(clientY) {
  return drag.others.filter((row) => {
    const box = row.getBoundingClientRect();
    return box.top + box.height / 2 < clientY;
  }).length;
}

function markTarget(index) {
  drag.others.forEach((row, at) => {
    row.classList.toggle('is-drop-before', at === index && index < drag.others.length);
    row.classList.toggle('is-drop-after', index === drag.others.length && at === drag.others.length - 1);
  });
}

function finish(apply) {
  if (!drag) return;
  const { row, handle, id, target, pointerId, kind: drag_kind, others } = drag;
  drag = null;
  row.classList.remove('is-dragging');
  row.style.transform = '';
  document.querySelectorAll('.is-drop-before, .is-drop-after').forEach((el) => {
    el.classList.remove('is-drop-before', 'is-drop-after');
  });
  try {
    handle.releasePointerCapture(pointerId);
  } catch {
    /* o ponteiro já foi liberado */
  }
  if (!apply) return;
  if (drag_kind === 'home') return applyHomeOrder(id, target);
  if (drag_kind === 'grid') return applyGridOrder(id, target, others);
}

function autoScroll(clientY) {
  if (clientY < EDGE) window.scrollBy(0, -SCROLL_STEP);
  else if (clientY > window.innerHeight - EDGE) window.scrollBy(0, SCROLL_STEP);
}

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
  document.addEventListener('pointerdown', (event) => {
    const handle =
      event.target instanceof Element ? event.target.closest('.habit-drag-handle, .home-drag-handle') : null;
    if (!handle || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const isHome = handle.classList.contains('home-drag-handle');
    const row = handle.closest(isHome ? '.home-layout-item' : '.habit-grid-row');
    if (!row) return;
    const kind = isHome ? 'home' : 'grid';
    const rows = isHome
      ? [...row.parentElement.children]
      : [...row.closest('.habit-grid').querySelectorAll('.habit-grid-row')];
    event.preventDefault();
    drag = {
      kind,
      id: isHome ? handle.dataset.homeBlock : handle.dataset.id,
      handle,
      row,
      pointerId: event.pointerId,
      startY: event.clientY,
      others: rows.filter((item) => item !== row),
      target: rows.indexOf(row),
    };
    handle.setPointerCapture(event.pointerId);
    row.classList.add('is-dragging');
  });
  document.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    event.preventDefault();
    autoScroll(event.clientY);
    drag.row.style.transform = `translateY(${event.clientY - drag.startY}px)`;
    drag.target = targetIndex(event.clientY);
    markTarget(drag.target);
  });
  document.addEventListener('pointerup', (event) => {
    if (drag && event.pointerId === drag.pointerId) finish(true);
  });
  document.addEventListener('pointercancel', (event) => {
    if (drag && event.pointerId === drag.pointerId) finish(false);
  });
  document.addEventListener('lostpointercapture', (event) => {
    if (drag && event.pointerId === drag.pointerId) finish(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    const handle = event.target instanceof Element ? event.target.closest('.habit-grid-row .habit-drag-handle') : null;
    if (!handle) return;
    event.preventDefault();
    moveGridHabit(handle.dataset.id, event.key === 'ArrowUp' ? -1 : 1);
  });
  window.addEventListener('blur', () => {
    if (drag) finish(false);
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
