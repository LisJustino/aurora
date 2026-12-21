const EDGE = 72;
const SCROLL_STEP = 14;

function targetIndex(drag, clientY) {
  return drag.others.filter((row) => {
    const box = row.getBoundingClientRect();
    return box.top + box.height / 2 < clientY;
  }).length;
}

function markTarget(drag, index) {
  drag.others.forEach((row, at) => {
    row.classList.toggle('is-drop-before', at === index && index < drag.others.length);
    row.classList.toggle('is-drop-after', index === drag.others.length && at === drag.others.length - 1);
  });
}

function autoScroll(clientY) {
  if (clientY < EDGE) window.scrollBy(0, -SCROLL_STEP);
  else if (clientY > window.innerHeight - EDGE) window.scrollBy(0, SCROLL_STEP);
}

function release(current) {
  current.row.classList.remove('is-dragging');
  current.row.style.transform = '';
  document.querySelectorAll('.is-drop-before, .is-drop-after').forEach((el) => {
    el.classList.remove('is-drop-before', 'is-drop-after');
  });
  try {
    current.handle.releasePointerCapture(current.pointerId);
  } catch {
    /* o ponteiro já foi liberado */
  }
}

/**
 * Arrastar uma linha pela alça (toque ou mouse). `start` recebe o alvo do toque e devolve
 * `{ handle, row, rows, id, ... }` ou null; `onDrop` recebe o arrasto com `target` (posição entre `others`).
 */
export function registerDragSort({ start, onDrop }) {
  let drag = null;
  const finish = (apply) => {
    if (!drag) return;
    const current = drag;
    drag = null;
    release(current);
    if (apply) onDrop(current);
  };
  const own = (event) => drag && event.pointerId === drag.pointerId;
  document.addEventListener('pointerdown', (event) => {
    if (!(event.target instanceof Element) || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const found = start(event.target);
    if (!found) return;
    event.preventDefault();
    const { handle, row, rows } = found;
    drag = {
      ...found,
      pointerId: event.pointerId,
      startY: event.clientY,
      others: rows.filter((item) => item !== row),
      target: rows.indexOf(row),
    };
    handle.setPointerCapture(event.pointerId);
    row.classList.add('is-dragging');
  });
  document.addEventListener('pointermove', (event) => {
    if (!own(event)) return;
    event.preventDefault();
    autoScroll(event.clientY);
    drag.row.style.transform = `translateY(${event.clientY - drag.startY}px)`;
    drag.target = targetIndex(drag, event.clientY);
    markTarget(drag, drag.target);
  });
  document.addEventListener('pointerup', (event) => {
    if (own(event)) finish(true);
  });
  document.addEventListener('pointercancel', (event) => {
    if (own(event)) finish(false);
  });
  document.addEventListener('lostpointercapture', (event) => {
    if (own(event)) finish(false);
  });
  window.addEventListener('blur', () => finish(false));
}
