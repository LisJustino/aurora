import { saveListOrder } from './list-actions.js';

const EDGE = 72;
const SCROLL_STEP = 14;
let drag = null;

const rowsOf = (list) => [...list.querySelectorAll(':scope > .list-item')];
const idsOf = (rows) => rows.map((row) => row.dataset.id);

/** Posição de destino: quantos dos outros itens ficam acima do ponteiro. */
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

function focusHandle(id) {
  requestAnimationFrame(() => document.querySelector(`.list-item-handle[data-id="${id}"]`)?.focus());
}

function finish(apply) {
  if (!drag) return;
  const { row, handle, id, target, pointerId, others, listName } = drag;
  drag = null;
  row.classList.remove('is-dragging');
  row.style.transform = '';
  document.querySelectorAll('.list-item.is-drop-before, .list-item.is-drop-after').forEach((el) => {
    el.classList.remove('is-drop-before', 'is-drop-after');
  });
  try {
    handle.releasePointerCapture(pointerId);
  } catch {
    /* o ponteiro já foi liberado */
  }
  if (!apply) return;
  const ids = idsOf(others);
  ids.splice(target, 0, id);
  saveListOrder(listName, ids);
}

function autoScroll(clientY) {
  if (clientY < EDGE) window.scrollBy(0, -SCROLL_STEP);
  else if (clientY > window.innerHeight - EDGE) window.scrollBy(0, SCROLL_STEP);
}

/** Reordenar itens de lista arrastando a alça (toque ou mouse) ou com as setas do teclado. */
export function registerListReorder() {
  document.addEventListener('pointerdown', (event) => {
    const handle = event.target instanceof Element ? event.target.closest('.list-item-handle') : null;
    if (!handle || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const row = handle.closest('.list-item');
    const list = row?.closest('[data-list-sortable]');
    if (!row || !list) return;
    event.preventDefault();
    const rows = rowsOf(list);
    drag = {
      id: row.dataset.id,
      listName: list.dataset.listSortable,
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
  window.addEventListener('blur', () => {
    if (drag) finish(false);
  });
  document.addEventListener('keydown', (event) => {
    const handle = event.target instanceof Element ? event.target.closest('.list-item-handle') : null;
    if (!handle || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    const row = handle.closest('.list-item');
    const list = row?.closest('[data-list-sortable]');
    if (!row || !list) return;
    event.preventDefault();
    const ids = idsOf(rowsOf(list));
    const from = ids.indexOf(row.dataset.id);
    const to = from + (event.key === 'ArrowUp' ? -1 : 1);
    if (to < 0 || to >= ids.length) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]);
    saveListOrder(list.dataset.listSortable, ids);
    focusHandle(row.dataset.id);
  });
}
