import { $ } from '../utils/dom.js';
import { orderOf } from './core.js';
import { commit } from './persistence.js';
import { filteredTasks } from './planning.js';
import { findTask } from './samples-backup.js';
import { S, ui } from './state.js';
import { fullDayLabel, today } from '../utils/dates.js';
import { rescheduleTask } from './task-reschedule.js';
import { placeTask } from './actions-my-day.js';

function renumberTasks() {
  [...S.tasks]
    .sort((a, b) => orderOf(a) - orderOf(b))
    .forEach((t, i) => {
      t.order = (i + 1) * 1000;
    });
}
export function moveTask(id, dir) {
  const list = filteredTasks().filter((t) => !t.done),
    i = list.findIndex((t) => t.id === id),
    j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  renumberTasks();
  const a = list[i],
    b = list[j],
    o = a.order;
  a.order = b.order;
  b.order = o;
  commit('tasks');
  requestAnimationFrame(() => {
    const el = $(`[data-action="${dir < 0 ? 'mv-up' : 'mv-down'}"][data-id="${id}"]`);
    if (el) el.focus();
  });
}

export function registerDragEvents() {
  document.addEventListener('dragstart', (e) => {
    // Meu dia: arrastar uma tarefa sem hora até um horário livre.
    const blockTask = e.target.closest && e.target.closest('.day-block-task[draggable]');
    if (blockTask) {
      ui.blockDragId = blockTask.dataset.blockTask;
      try {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', ui.blockDragId);
      } catch (x) {
        /* ok */
      }
      return;
    }
    const li = e.target.closest && e.target.closest('.task[draggable]');
    if (li) {
      ui.dragId = li.dataset.k;
      try {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', li.dataset.k);
      } catch (x) {
        /* ok */
      }
    }
  });
  document.addEventListener('dragover', (e) => {
    if (ui.blockDragId && e.target.closest) {
      const slot = e.target.closest('.day-slot[data-slot-start]');
      document.querySelectorAll('.day-slot.is-drop').forEach((el) => el !== slot && el.classList.remove('is-drop'));
      if (slot) {
        e.preventDefault();
        slot.classList.add('is-drop');
      }
      return;
    }
    if (!ui.dragId || !e.target.closest) return;
    // Soltar num dia da faixa da semana muda o dia da tarefa.
    const day = e.target.closest('.plan-week-day');
    if (day) {
      e.preventDefault();
      document.querySelectorAll('.plan-week-day.is-drop').forEach((el) => el !== day && el.classList.remove('is-drop'));
      day.classList.add('is-drop');
      return;
    }
    // Reordenar só vale na ordem manual.
    if (ui.filters.sort === 'manual' && e.target.closest('.task[draggable]')) e.preventDefault();
  });
  document.addEventListener('drop', (e) => {
    if (ui.blockDragId) {
      const slot = e.target.closest && e.target.closest('.day-slot[data-slot-start]');
      const id = ui.blockDragId;
      ui.blockDragId = null;
      document.querySelectorAll('.day-slot.is-drop').forEach((el) => el.classList.remove('is-drop'));
      if (!slot) return;
      e.preventDefault();
      placeTask(id, Math.ceil(Number(slot.dataset.slotStart) / 5) * 5);
      return;
    }
    const day = e.target.closest && e.target.closest('.plan-week-day');
    if (day && ui.dragId) {
      e.preventDefault();
      const id = ui.dragId;
      ui.dragId = null;
      day.classList.remove('is-drop');
      rescheduleTask(
        id,
        day.dataset.v,
        `Tarefa passada para ${fullDayLabel(day.dataset.v, today()).toLocaleLowerCase('pt-BR')}.`,
      );
      return;
    }
    const li = e.target.closest && e.target.closest('.task[draggable]');
    if (!li || !ui.dragId || ui.filters.sort !== 'manual') return;
    e.preventDefault();
    const d = findTask(ui.dragId),
      t = findTask(li.dataset.k);
    ui.dragId = null;
    if (!d || !t || d === t) return;
    renumberTasks();
    d.order = t.order - 500;
    commit('tasks');
  });
  document.addEventListener('dragend', () => {
    document
      .querySelectorAll('.plan-week-day.is-drop, .day-slot.is-drop')
      .forEach((el) => el.classList.remove('is-drop'));
    ui.dragId = null;
    ui.blockDragId = null;
  });
}
