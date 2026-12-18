function setupKeyboardViewportSafety() {
  if (typeof window === 'undefined' || !('visualViewport' in window)) return;
  if (window.__auroraKeyboardViewportSafety) return;

  const updateKeyboardInset = () => {
    const viewport = window.visualViewport;
    const keyboardInset = Math.max(0, window.innerHeight - viewport.height - (viewport.offsetTop || 0));
    document.documentElement.style.setProperty('--keyboard-offset', `${keyboardInset}px`);

    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || active.closest('#dlg')) return;
    if (!active.matches('input, textarea, select, [contenteditable="true"]')) return;
    if (keyboardInset > 100) {
      active.scrollIntoView({ block: 'center', inline: 'nearest' });
    }
  };

  window.visualViewport.addEventListener('resize', updateKeyboardInset);
  window.visualViewport.addEventListener('scroll', updateKeyboardInset);
  document.addEventListener(
    'focusin',
    (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || target.closest('#dlg')) return;
      if (!target.matches('input, textarea, select, [contenteditable="true"]')) return;
      if (!window.visualViewport || window.visualViewport.height >= window.innerHeight) return;
      target.scrollIntoView({ block: 'center', inline: 'nearest' });
    },
    true,
  );

  // No iPhone (app na tela de início), depois que o teclado fecha a barra de baixo às vezes fica parada
  // onde o teclado terminava, no meio da tela, até a página rolar. Um passo mínimo de rolagem depois que o
  // teclado sai faz o Safari recalcular a tela e a barra volta para o rodapé.
  let settleTimer = 0;
  document.addEventListener(
    'focusout',
    (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || !target.matches('input, textarea, select, [contenteditable="true"]'))
        return;
      clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        const active = document.activeElement;
        if (active instanceof HTMLElement && active.matches('input, textarea, [contenteditable="true"]')) return;
        const y = window.scrollY;
        window.scrollTo(window.scrollX, y + 1);
        window.scrollTo(window.scrollX, y);
        document.documentElement.style.setProperty('--keyboard-offset', '0px');
      }, 350);
    },
    true,
  );

  window.__auroraKeyboardViewportSafety = true;
}

export function registerViewportKeyboard() {
  setupKeyboardViewportSafety();
}
