// @ts-check
// Arrastar uma tarefa para um dia do mês, com o mouse. Pelo teclado e no toque, o dia muda na folha da tarefa.

const ROWS = '.day-names li, .path-item, .list-row';

/**
 * @param {HTMLElement} area quem guarda as tarefas (`data-key`) e os dias (`data-drop`)
 * @param {{ canMove: (key: string, from: string) => boolean, canDrop: (to: string, from: string) => boolean,
 *   onDrop: (key: string, to: string) => void, signal?: AbortSignal }} options
 *   `from` é o dia do mês de onde ela sai, ou vazio quando sai da lista ao lado
 */
export function dragToDay(area, { canMove, canDrop, onDrop, signal }) {
  /** @type {{ row: HTMLElement, key: string, from: string } | null} */
  let drag = null;
  /** @type {HTMLElement | null} */
  let target = null;

  const closest = (event, selector) =>
    /** @type {HTMLElement | null} */ (event.target instanceof Element ? event.target.closest(selector) : null);
  const taskOf = (/** @type {HTMLElement} */ row) => ({
    key: row.dataset.key || row.querySelector('[data-key]')?.getAttribute('data-key') || '',
    from: /** @type {HTMLElement | null} */ (row.closest('[data-drop]'))?.dataset.drop || '',
  });
  const dayAt = (event) => {
    const day = closest(event, '[data-drop]');
    return day && drag && canDrop(day.dataset.drop || '', drag.from) ? day : null;
  };

  function aim(day) {
    if (day === target) return;
    target?.classList.remove('is-target');
    day?.classList.add('is-target');
    target = day;
  }

  function finish() {
    drag?.row.classList.remove('is-dragging-day');
    drag?.row.removeAttribute('draggable');
    drag = null;
    aim(null);
  }

  /** @type {(type: string, listener: (event: any) => void) => void} */
  const on = (type, listener) => area.addEventListener(type, listener, { signal });

  // Só a linha que pode mudar de dia vira arrastável, e só quando o mouse a segura.
  on('pointerdown', (event) => {
    if (event.pointerType !== 'mouse' || event.button || !area.querySelector('[data-drop]')) return;
    const row = closest(event, ROWS);
    if (!row) return;
    const { key, from } = taskOf(row);
    if (key && canMove(key, from)) row.draggable = true;
    else row.removeAttribute('draggable');
  });
  on('dragstart', (event) => {
    const row = closest(event, ROWS);
    if (!row?.draggable) return;
    drag = { row, ...taskOf(row) };
    event.dataTransfer.effectAllowed = 'move';
    // O Firefox só começa a arrastar se houver algum dado.
    event.dataTransfer.setData('text/plain', row.querySelector('b, span')?.textContent || '');
    row.classList.add('is-dragging-day');
  });
  on('dragover', (event) => {
    if (!drag) return;
    const day = dayAt(event);
    aim(day);
    if (!day) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  });
  on('dragleave', (event) => {
    if (!area.contains(event.relatedTarget)) aim(null);
  });
  on('drop', (event) => {
    const day = dayAt(event);
    if (!drag || !day) return;
    event.preventDefault();
    const { key } = drag;
    finish();
    onDrop(key, day.dataset.drop || '');
  });
  on('dragend', finish);
}
