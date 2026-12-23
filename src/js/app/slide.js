import { $$ } from '../utils/dom.js';

const MOVE = { duration: 250, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' };

/**
 * Redesenha a tela e leva cada item da lista do lugar antigo ao novo. Quem anda é o próprio item, e não uma imagem
 * dele: tocar no meio do caminho vale. O que chega ou muda de tamanho aparece já no lugar, sem cobrir os outros.
 * @param {() => void} draw
 */
export function slide(draw) {
  const places = () =>
    $$('#page [data-item], #demo [data-item]').map((row) => ({ row, box: row.getBoundingClientRect() }));
  const before = new Map(places().map(({ row, box }) => [row.dataset.item, box]));
  draw();
  for (const { row, box } of places()) {
    const old = before.get(row.dataset.item);
    if (old?.height !== box.height) row.animate({ opacity: [0, 1] }, MOVE);
    else if (old.top !== box.top) row.animate({ transform: [`translateY(${old.top - box.top}px)`, 'none'] }, MOVE);
  }
}
