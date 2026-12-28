// @ts-check
// Aplica na página as escolhas de leitura guardadas na conta.
const LARGE_TEXT = 1.25;

/** @param {any} look */
export function applyLook({ mode, textScale = 1, ...look }) {
  const root = document.documentElement;
  const mark = (name, value) => (value ? root.setAttribute(name, value) : root.removeAttribute(name));
  if (mode) /** @type {any} */ (window).auroraManifestTheme?.setMode(mode);
  root.style.setProperty('--text-scale', String(textScale));
  mark('data-text', textScale >= LARGE_TEXT && 'large');
  mark('data-color', look.color);
  mark('data-contrast', look.contrast && 'high');
  mark('data-motion', look.reduceMotion && 'reduce');
  mark('data-font', look.readableFont && 'legible');
  mark('data-spacing', look.wideSpacing && 'wide');
  mark('data-links', look.underlineLinks && 'underline');
}

/** Com letra grande, frase comprida não cabe em campo de uma linha. */
export const hasLargeText = () => document.documentElement.dataset.text === 'large';
