// @ts-check
// O ano em linha: um ponto da cor de cada mês e o que foi prometido nele.
import { h } from '../utils/dom.js';

/** @param {{ name: string, color?: string, goals?: any[] }[]} months sem `color`, o ponto fica neutro */
export const yearPath = (months) =>
  h`<ol class="year-path">${months.map(
    ({ name, color, goals = [] }) =>
      h`<li class="${goals.length > 0 && 'has-goals'}" style="${color ? `--tone:${color}` : ''}"><h2>${name}</h2>${goals}</li>`,
  )}</ol>`;
