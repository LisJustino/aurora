// Abas e filtros que rolam para o lado: marca qual borda ainda esconde conteúdo.
const SCROLL_STRIPS = '.tabs, .scroll-x, .scroll-fade-x, .lists-index, .main[data-route="planejar"] .chips';
export function updateScrollEdge(strip) {
  const max = strip.scrollWidth - strip.clientWidth;
  if (max <= 2) return void strip.removeAttribute('data-scroll-edge');
  const atStart = strip.scrollLeft <= 2;
  const atEnd = strip.scrollLeft >= max - 2;
  strip.dataset.scrollEdge = atStart ? 'end' : atEnd ? 'start' : 'both';
}
export function markScrollEdges(root) {
  root.querySelectorAll(SCROLL_STRIPS).forEach(updateScrollEdge);
}
export const isScrollStrip = (el) => el instanceof Element && el.matches(SCROLL_STRIPS);
