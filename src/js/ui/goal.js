// @ts-check
import { dataset, h } from '../utils/dom.js';
import { duo } from './icons.js';
import { sun } from './sun.js';

const BANDS = 6;

const HUES = ['green', 'orange', 'purple', 'blue', 'pink', 'teal', 'red', 'yellow'];

/** Cada meta da lista com uma cor, pela ordem. @param {number} index */
export const goalHue = (index) => `var(--c-${HUES[index % HUES.length]})`;

/** O sol de uma meta, de 0 a 1. @param {number} share */
export const goalSun = (share) => sun(BANDS, Math.round(share * BANDS));

/**
 * O que se promete no ano: o sol, o nome com quanto já foi e, à direita, o que dá para fazer.
 * @param {{ title: string, note: any, share: number, data?: Record<string, string>, action?: any, color?: string, icon?: string }} goal
 *   com `data`, o nome abre a meta. Com `color`, o quanto já foi vira uma barra dessa cor, com `icon` no lugar do sol
 */
export function goalRow({ title, note, share, data, action, color, icon }) {
  const bar = color && h`<i class="goal-bar" style="--share:${Math.round(share * 100)}%"></i>`;
  const words = h`<b>${title}</b>${bar}<small>${note}</small>`;
  const text = icon ? h`<i class="item-mark entry-mark">${duo(icon)}</i><span>${words}</span>` : words;
  return h`<div class="goal ${color && 'has-bar'} ${icon && 'has-mark'}"${color && h` style="--hue:${color}"`}>${!color && goalSun(share)}${
    data ? h`<button class="goal-text" type="button"${dataset(data)}>${text}</button>` : h`<div>${text}</div>`
  }${action}</div>`;
}
