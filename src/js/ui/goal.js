// @ts-check
import { dataset, h } from '../utils/dom.js';
import { sun } from './sun.js';

const BANDS = 6;

/** O sol de uma meta, de 0 a 1. @param {number} share */
export const goalSun = (share) => sun(BANDS, Math.round(share * BANDS));

/**
 * O que se promete no ano: o sol, o nome com quanto já foi e, à direita, o que dá para fazer.
 * @param {{ title: string, note: string, share: number, data?: Record<string, string>, action?: any, color?: string }} goal
 *   com `data`, o nome abre a meta. Com `color`, o quanto já foi vira uma barra dessa cor, no lugar do sol
 */
export function goalRow({ title, note, share, data, action, color }) {
  const bar = color && h`<i class="goal-bar" style="--share:${Math.round(share * 100)}%"></i>`;
  const text = h`<b>${title}</b>${bar}<small>${note}</small>`;
  return h`<div class="goal ${color && 'has-bar'}"${color && h` style="--hue:${color}"`}>${!color && goalSun(share)}${
    data ? h`<button class="goal-text" type="button"${dataset(data)}>${text}</button>` : h`<div>${text}</div>`
  }${action}</div>`;
}
