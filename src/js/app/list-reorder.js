import { registerDragSort } from './drag-sort.js';
import { saveListOrder } from './list-actions.js';

const rowsOf = (list) => [...list.querySelectorAll(':scope > .list-item')];
const idsOf = (rows) => rows.map((row) => row.dataset.id);

function focusHandle(id) {
  requestAnimationFrame(() => document.querySelector(`.list-item-handle[data-id="${id}"]`)?.focus());
}

/** Reordenar itens de lista arrastando a alça (toque ou mouse) ou com as setas do teclado. */
export function registerListReorder() {
  registerDragSort({
    start: (target) => {
      const handle = target.closest('.list-item-handle');
      const row = handle?.closest('.list-item');
      const list = row?.closest('[data-list-sortable]');
      if (!row || !list) return null;
      return { handle, row, rows: rowsOf(list), id: row.dataset.id, listName: list.dataset.listSortable };
    },
    onDrop: ({ id, target, others, listName }) => {
      const ids = idsOf(others);
      ids.splice(target, 0, id);
      saveListOrder(listName, ids);
    },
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
