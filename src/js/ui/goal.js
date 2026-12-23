// @ts-check
import { dataset, h } from '../utils/dom.js';
import { sun } from './sun.js';

const BANDS = 6;

/** O sol de uma meta, de 0 a 1. @param {number} share */
export const goalSun = (share) => sun(BANDS, Math.round(share * BANDS));

/**
 * O que se promete no ano: o sol, o nome com quanto já foi e, à direita, o que dá para fazer.
 * @param {{ title: string, note: string, share: number, data?: Record<string, string>, action?: any }} goal
 *   com `data`, o nome abre a meta
 */
export function goalRow({ title, note, share, data, action }) {
  const text = h`<b>${title}</b><small>${note}</small>`;
  return h`<div class="goal">${goalSun(share)}${
    data ? h`<button class="goal-text" type="button"${dataset(data)}>${text}</button>` : h`<div>${text}</div>`
  }${action}</div>`;
}
