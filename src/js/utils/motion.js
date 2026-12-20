const PROGRESS_RING_SELECTOR = '.home-head .ring-fg, .annual-plan-progress-ring';

export function prefersReducedMotion(userPreference = false) {
  const root = typeof document !== 'undefined' ? document.documentElement : null;
  const dataPreference =
    root?.dataset.motion === 'reduce' ||
    (typeof root?.hasAttribute === 'function' &&
      root.hasAttribute('data-reduce-motion') &&
      !['false', '0'].includes(root.getAttribute('data-reduce-motion')));
  const systemPreference =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return Boolean(userPreference || dataPreference || systemPreference);
}

function runMotion(element, className, onFinish = () => {}) {
  if (!element?.classList || prefersReducedMotion()) {
    onFinish();
    return false;
  }
  element.classList.remove(className);
  void element.offsetWidth;
  const finish = (event) => {
    if (event.target !== element) return;
    element.removeEventListener('animationend', finish);
    element.removeEventListener('animationcancel', finish);
    element.classList.remove(className);
    onFinish();
  };
  element.addEventListener('animationend', finish);
  element.addEventListener('animationcancel', finish);
  element.classList.add(className);
  return true;
}

function progressRingEntries(root) {
  if (!root?.querySelectorAll) return [];
  const indexes = { annual: 0, stroke: 0 };
  return [...root.querySelectorAll(PROGRESS_RING_SELECTOR)]
    .map((element) => {
      const type = element.matches('.annual-plan-progress-ring') ? 'annual' : 'stroke';
      const key = `${type}:${indexes[type]++}`;
      const value =
        type === 'annual'
          ? Number.parseFloat(element.style.getPropertyValue('--annual-progress'))
          : Number(element.getAttribute('stroke-dashoffset'));
      return { element, key, type, value };
    })
    .filter(({ value }) => Number.isFinite(value));
}

export function captureProgressRings(root) {
  return progressRingEntries(root).map(({ key, value }) => ({ key, value }));
}

function animateProgressRing(element, fromValue, toValue) {
  if (!element?.classList) return false;
  const annual = element.matches('.annual-plan-progress-ring');
  const from = Number(fromValue);
  const to =
    toValue === undefined
      ? annual
        ? Number.parseFloat(element.style.getPropertyValue('--annual-progress'))
        : Number(element.getAttribute('stroke-dashoffset'))
      : Number(toValue);
  if (!Number.isFinite(from) || !Number.isFinite(to) || from === to) return false;
  const unit = annual ? '%' : '';
  element.style.setProperty('--motion-progress-from', `${from}${unit}`);
  element.style.setProperty('--motion-progress-to', `${to}${unit}`);
  return runMotion(element, 'is-progress-animating', () => {
    element.style.removeProperty('--motion-progress-from');
    element.style.removeProperty('--motion-progress-to');
  });
}

export function animateProgressRings(root, previousRings = []) {
  const previous = new Map(previousRings.map(({ key, value }) => [key, value]));
  progressRingEntries(root).forEach(({ element, key, value }) => {
    const from = previous.get(key);
    if (Number.isFinite(from) && from !== value) animateProgressRing(element, from, value);
  });
}

export function playMotion(element, className) {
  return runMotion(element, className);
}

const COUNTER_SELECTOR = '.hero-num .money[data-cents], .fin-stat .v .money[data-cents]';
const COUNTER_MS = 380;
const seenCounters = new Set();
let counterFrame = 0;

function counterKey(element, index) {
  const area = element.closest('[aria-label]')?.getAttribute('aria-label') || '';
  return `${area}|${index}`;
}

export function captureCounters(root) {
  if (!root?.querySelectorAll) return [];
  return [...root.querySelectorAll(COUNTER_SELECTOR)].map((element, index) => ({
    key: counterKey(element, index),
    value: Number(element.dataset.cents),
  }));
}

// Os valores grandes de Dinheiro contam até o número novo; na primeira visita da tela contam desde o zero.
export function animateCounters(root, previous, format, routeKey) {
  cancelAnimationFrame(counterFrame);
  if (!root?.querySelectorAll || prefersReducedMotion()) return;
  const before = new Map(previous.map(({ key, value }) => [key, value]));
  const jobs = [];
  root.querySelectorAll(COUNTER_SELECTOR).forEach((element, index) => {
    const to = Number(element.dataset.cents);
    if (!Number.isFinite(to)) return;
    const key = counterKey(element, index);
    let from = before.get(key);
    if (!Number.isFinite(from)) {
      const visit = `${routeKey}|${key}`;
      if (seenCounters.has(visit)) return;
      seenCounters.add(visit);
      from = 0;
    }
    if (from !== to) jobs.push({ element, from, to });
  });
  if (!jobs.length) return;
  const start = performance.now();
  const step = (now) => {
    const progress = Math.min(1, (now - start) / COUNTER_MS);
    const eased = 1 - (1 - progress) ** 3;
    jobs.forEach(({ element, from, to }) => {
      if (element.isConnected) element.textContent = format(Math.round(from + (to - from) * eased));
    });
    if (progress < 1) counterFrame = requestAnimationFrame(step);
  };
  counterFrame = requestAnimationFrame(step);
}

let pendingTabSlide = 0;

export function rememberTabDirection(element) {
  pendingTabSlide = 0;
  const tab = element?.closest?.('[role="tab"]');
  const list = tab?.closest('[role="tablist"]');
  if (!tab || !list) return;
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  const from = tabs.findIndex((item) => item.getAttribute('aria-selected') === 'true');
  const to = tabs.indexOf(tab);
  if (from >= 0 && to >= 0 && from !== to) pendingTabSlide = to > from ? 1 : -1;
}

// Ao trocar de aba, o que vem abaixo das abas entra deslizando do lado para onde a pessoa foi.
export function slideTabContent(root) {
  const direction = pendingTabSlide;
  pendingTabSlide = 0;
  if (!direction || !root?.querySelector || prefersReducedMotion()) return;
  const main = root.querySelector('.main');
  const list = main?.querySelector('[role="tablist"]');
  if (!list) return;
  let node = list;
  while (node.parentElement && node.parentElement !== main && !node.nextElementSibling) node = node.parentElement;
  for (let next = node.nextElementSibling; next; next = next.nextElementSibling) {
    next.animate(
      [
        { opacity: 0, transform: `translateX(${direction * 16}px)` },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 240, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' },
    );
  }
}

// Cartão tocado vira o modal: a folha abre a partir do retângulo do cartão, em vez de subir da base.
export function expandDialogFromSource(dialog, sourceRect) {
  const panel = dialog?.querySelector('.dlg');
  if (!panel?.animate || !sourceRect?.width || prefersReducedMotion()) return false;
  const box = panel.getBoundingClientRect();
  if (!box.width || !box.height) return false;
  const top = sourceRect.top - box.top;
  const left = sourceRect.left - box.left;
  const right = box.right - sourceRect.right;
  const bottom = box.bottom - sourceRect.bottom;
  dialog.classList.add('is-expanding');
  const animation = panel.animate(
    [
      { clipPath: `inset(${top}px ${right}px ${bottom}px ${left}px round 14px)`, opacity: 0.5 },
      { clipPath: 'inset(0px 0px 0px 0px round 0px)', opacity: 1 },
    ],
    { duration: 340, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' },
  );
  const done = () => dialog.classList.remove('is-expanding');
  animation.addEventListener('finish', done);
  animation.addEventListener('cancel', done);
  return true;
}
