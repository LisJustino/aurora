// No iPhone, o seletor de data avisa a cada toque num dia, com ele ainda aberto. Quem abrisse uma folha
// nessa hora a deixaria por baixo do seletor. Então a escolha só vale quando o seletor fecha. Limpar também é escolha.
import { isApplePhone } from '../services/pwa-install.js';

const waiting = new WeakSet();

/**
 * @param {HTMLInputElement} input
 * @param {() => void} run
 */
export function whenPicked(input, run) {
  const isOpen = input.type === 'date' && document.activeElement === input && isApplePhone();
  if (!isOpen) return run();
  if (waiting.has(input)) return;
  waiting.add(input);
  input.addEventListener(
    'blur',
    () => {
      waiting.delete(input);
      run();
    },
    { once: true },
  );
}
