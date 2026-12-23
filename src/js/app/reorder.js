// @ts-check
// Mudar a ordem de uma lista: arrastar pela alça, com o dedo ou o mouse, ou usar as setas do teclado.

const EDGE = 56;
const SCROLL_STEP = 10;
const BOTTOM_BAR = 88;

/**
 * @param {HTMLElement} area quem guarda as linhas (`data-item`), cada uma com a sua alça (`data-grip`)
 * @param {{ onMove: (id: string, to: number) => void, signal?: AbortSignal, scrollsPage?: boolean }} options
 *   `to` é a posição nova. Com `scrollsPage`, quem rola é a página, e não a área
 */
export function reorder(area, { onMove, signal, scrollsPage = false }) {
  /** @type {{ row: HTMLElement, rows: HTMLElement[], from: number, to: number, startY: number, step: number } | null} */
  let drag = null;

  const rowsOf = (row) =>
    /** @type {HTMLElement[]} */ ([...(row.parentElement?.querySelectorAll('[data-item]') || [])]);
  const gripOf = ({ target }) => (target instanceof Element ? target.closest('[data-grip]') : null);
  const rowOf = (grip) => /** @type {HTMLElement} */ (grip.closest('[data-item]'));
  // A área pode rolar no meio do caminho, então a conta é feita com a posição dentro dela.
  const yIn = (event) => (scrollsPage ? event.pageY : event.clientY + area.scrollTop);

  function place(event) {
    if (!drag) return;
    const { row, rows, from, startY, step } = drag;
    const distance = yIn(event) - startY;
    drag.to = Math.max(0, Math.min(rows.length - 1, from + Math.round(distance / step)));
    row.style.transform = `translateY(${distance}px)`;
    rows.forEach((other, index) => {
      if (other === row || !drag) return;
      const passed = Number(index > from && index <= drag.to) - Number(index < from && index >= drag.to);
      other.style.transform = passed ? `translateY(${-passed * step}px)` : '';
    });
  }

  function finish(isDrop) {
    if (!drag) return;
    const { row, rows, from, to } = drag;
    drag = null;
    row.classList.remove('is-dragging');
    for (const other of rows) other.style.transform = '';
    if (isDrop && to !== from) onMove(row.dataset.item || '', to);
  }

  area.addEventListener(
    'pointerdown',
    (event) => {
      const grip = gripOf(event);
      if (!grip || event.button) return;
      const row = rowOf(grip);
      const rows = rowsOf(row);
      const from = rows.indexOf(row);
      const next = rows[from + 1] || rows[from - 1];
      if (!next) return;
      const step = Math.abs(next.offsetTop - row.offsetTop);
      drag = { row, rows, from, to: from, startY: yIn(event), step };
      row.classList.add('is-dragging');
      grip.setPointerCapture(event.pointerId);
    },
    { signal },
  );
  area.addEventListener(
    'pointermove',
    (event) => {
      if (!drag) return;
      const box = scrollsPage ? { top: 0, bottom: window.innerHeight - BOTTOM_BAR } : area.getBoundingClientRect();
      const scroller = scrollsPage ? window : area;
      if (event.clientY < box.top + EDGE) scroller.scrollBy(0, -SCROLL_STEP);
      else if (event.clientY > box.bottom - EDGE) scroller.scrollBy(0, SCROLL_STEP);
      place(event);
    },
    { signal },
  );
  area.addEventListener('pointerup', () => finish(true), { signal });
  area.addEventListener('pointercancel', () => finish(false), { signal });
  area.addEventListener(
    'keydown',
    (event) => {
      const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
      const grip = gripOf(event);
      if (!step || !grip) return;
      event.preventDefault();
      const row = rowOf(grip);
      const rows = rowsOf(row);
      const to = rows.indexOf(row) + step;
      if (to >= 0 && to < rows.length) onMove(row.dataset.item || '', to);
    },
    { signal },
  );
}
