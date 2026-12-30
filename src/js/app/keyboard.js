// O teclado do celular cobre a tela sem mudar a altura da página. Aqui se mede quanto ele cobre.

/** Menos que isto é a barra do navegador, não o teclado. */
const SMALLEST = 120;

/**
 * @param {(covered: number) => void} onChange os pixels cobertos embaixo, ou 0 sem teclado
 * @param {AbortSignal} signal
 */
export function watchKeyboard(onChange, signal) {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const measure = () => {
    const covered = Math.round(window.innerHeight - viewport.height - viewport.offsetTop);
    // Com a tela ampliada pelos dedos, a parte que falta não é teclado.
    onChange(covered > SMALLEST && viewport.scale < 1.1 ? covered : 0);
  };
  viewport.addEventListener('resize', measure, { signal });
  viewport.addEventListener('scroll', measure, { signal });
}
