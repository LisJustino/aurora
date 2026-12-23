// @ts-check
// Letra, contraste e movimento escolhidos na tela de entrada. Ficam neste aparelho, porque ainda não há conta.
import { applyLook } from './look.js';

const KEY = 'aurora:look';

/** @returns {any} */
export function readDeviceLook() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {
    return {};
  }
}

export function useDeviceLook() {
  applyLook(readDeviceLook());
}

/** @param {any} look */
export function saveDeviceLook(look) {
  try {
    localStorage.setItem(KEY, JSON.stringify(look));
  } catch {
    // Sem armazenamento, a escolha vale até a página fechar.
  }
  applyLook(look);
}
