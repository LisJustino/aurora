// @ts-check
// Os doze meses juntos. Cada ponto é uma coisa prometida para o mês, cheio quando cumprida.
import { h } from '../utils/dom.js';

const MAX_DOTS = 8;

/**
 * @param {{ name: string, value: number, dots: { color: string, done: boolean }[], isNow?: boolean }[]} months
 * @param {number} selected o mês aberto, de 1 a 12
 */
export const yearGrid = (months, selected) =>
  h`<div class="year-grid" role="group" aria-label="Meses">${months.map(
    ({ name, value, dots, isNow }) =>
      h`<button class="${isNow && 'is-now'}" type="button" data-action="month" data-value="${value}" aria-pressed="${String(value === selected)}"
        aria-label="${name}${dots.length > 0 && `, ${dots.length} ${dots.length === 1 ? 'coisa marcada' : 'coisas marcadas'}`}"><b aria-hidden="true">${name.slice(0, 3)}</b><span aria-hidden="true">${dots
          .slice(0, MAX_DOTS)
          .map(({ color, done }) => h`<i class="${!done && 'is-open'}" style="--hue:${color}"></i>`)}</span></button>`,
  )}</div>`;
