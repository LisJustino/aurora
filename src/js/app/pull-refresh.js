// @ts-check
// Puxar a tela para baixo, a partir do topo, lê tudo de novo. No app instalado do iPhone não há outro jeito de pedir.
import { pullNotice } from '../ui/pull-notice.js';

// Antes disso o dedo ainda pode estar só tocando.
const START = 4;
const DISTANCE = 130;
const MAX_OFFSET = 88;
const RESTING_OFFSET = 64;
// Quem rola depressa até o topo não está pedindo para atualizar.
const QUIET_AFTER_SCROLL = 400;
const SHORTEST_WAIT = 500;
const SETTLE_TIME = 250;

const OUTSIDE = '.tab-bar, #whole, .capture, .dropdown-menu, [data-grip]';

const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));

function isInsideScrolled(target) {
  for (let node = target; node && node !== document.body; node = node.parentElement)
    if (node.scrollTop > 0) return true;
  return false;
}

/**
 * @param {{ root: HTMLElement, page: HTMLElement, notice: HTMLElement }} parts `notice` fica logo acima de `page`
 * @param {{ onRefresh: () => Promise<void>, isBusy: () => boolean, signal: AbortSignal }} options `isBusy` diz se há
 *   algo aberto por cima da tela
 */
export function pullToRefresh({ root, page, notice }, { onRefresh, isBusy, signal }) {
  /** @type {{ x: number, y: number, pulled: number, isPulling: boolean } | null} */
  let touch = null;
  let isRefreshing = false;
  let scrolledAt = -Infinity;
  let shown = '';

  function show(text, share) {
    const html = pullNotice({ text, share }).s;
    if (html !== shown) notice.innerHTML = html;
    shown = html;
  }

  function move(offset, { settle = false } = {}) {
    for (const part of [page, notice]) {
      part.classList.toggle('is-settling', settle);
      part.style.translate = offset ? `0 ${offset.toFixed(1)}px` : '';
    }
  }

  async function release() {
    touch = null;
    move(0, { settle: true });
    await wait(SETTLE_TIME);
    // Fora da vista, o leitor de tela ainda acharia o texto.
    if (touch || isRefreshing) return;
    notice.replaceChildren();
    shown = '';
  }

  async function refresh() {
    isRefreshing = true;
    touch = null;
    notice.classList.add('is-refreshing');
    show('Atualizando…', 1);
    move(RESTING_OFFSET, { settle: true });
    try {
      await Promise.all([onRefresh(), wait(SHORTEST_WAIT)]);
    } finally {
      isRefreshing = false;
      notice.classList.remove('is-refreshing');
      release();
    }
  }

  window.addEventListener(
    'scroll',
    () => {
      if (window.scrollY > 0) scrolledAt = performance.now();
    },
    { passive: true, signal },
  );
  root.addEventListener(
    'touchstart',
    ({ touches, target }) => {
      if (touch) {
        release();
        return;
      }
      const isAtTop = window.scrollY <= 0 && performance.now() - scrolledAt > QUIET_AFTER_SCROLL;
      if (isRefreshing || touches.length !== 1 || !isAtTop || isBusy()) return;
      if (!(target instanceof Element) || target.closest(OUTSIDE) || isInsideScrolled(target)) return;
      touch = { x: touches[0].clientX, y: touches[0].clientY, pulled: 0, isPulling: false };
    },
    { passive: true, signal },
  );
  root.addEventListener(
    'touchmove',
    (event) => {
      if (!touch) return;
      const down = event.touches[0].clientY - touch.y;
      if (!touch.isPulling) {
        const aside = Math.abs(event.touches[0].clientX - touch.x);
        if (Math.max(Math.abs(down), aside) < START) return;
        // Sem poder segurar a rolagem, a página andaria duas vezes.
        if (down <= aside || !event.cancelable) {
          touch = null;
          return;
        }
        touch.isPulling = true;
      }
      event.preventDefault();
      touch.pulled = Math.max(0, down);
      const share = Math.min(1, touch.pulled / DISTANCE);
      show(share < 1 ? 'Puxe para atualizar' : 'Solte para atualizar', share);
      move(MAX_OFFSET * (1 - Math.exp(-touch.pulled / DISTANCE)));
    },
    { passive: false, signal },
  );
  root.addEventListener(
    'touchend',
    () => {
      if (!touch?.isPulling) touch = null;
      else if (touch.pulled >= DISTANCE) refresh();
      else release();
    },
    { signal },
  );
  root.addEventListener('touchcancel', () => touch && release(), { signal });
}
