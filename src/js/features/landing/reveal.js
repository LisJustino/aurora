const TARGETS = '.landing-steps-grid li, .landing-trust-grid article';
const MAX_STAGGER = 3;
const STAGGER_MS = 70;

function motionIsReduced() {
  return (
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    document.documentElement.dataset.motion === 'reduce'
  );
}

// Faz os blocos abaixo da dobra entrarem uma vez, em sequência, ao chegarem na tela.
export function startLandingReveal(root) {
  if (!('IntersectionObserver' in window) || motionIsReduced()) return () => {};

  const fold = window.innerHeight * 0.92;
  const pending = [...root.querySelectorAll(TARGETS)].filter((item) => item.getBoundingClientRect().top > fold);
  const seen = new Map();
  pending.forEach((item) => {
    const position = seen.get(item.parentElement) || 0;
    seen.set(item.parentElement, position + 1);
    item.style.setProperty('--reveal-delay', `${Math.min(position, MAX_STAGGER) * STAGGER_MS}ms`);
    item.classList.add('reveal-pending');
  });

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-revealed');
        observer.unobserve(entry.target);
      });
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
  );
  pending.forEach((item) => observer.observe(item));

  return () => {
    observer.disconnect();
    pending.forEach((item) => {
      item.classList.remove('reveal-pending', 'is-revealed');
      item.style.removeProperty('--reveal-delay');
    });
  };
}
