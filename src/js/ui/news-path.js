// @ts-check
// As novidades no caminho: ponto e o quê. A mais nova de todas abre com o sol.
import { h } from '../utils/dom.js';
import { sun } from './sun.js';

/**
 * @param {{ title: string, description?: string }[]} items
 * @param {boolean} [isLatest] o primeiro item ganha o sol e o título maior
 */
export const newsPath = (items, isLatest = false) =>
  h`<ul class="path is-news">${items.map(
    ({ title, description }, index) => h`<li class="path-item ${isLatest && !index && 'is-first'}">
      ${isLatest && !index ? sun(3, 3) : h`<span class="path-dot"></span>`}<span class="path-text"><b>${title}</b>${
        description && h`<small>${description}</small>`
      }</span></li>`,
  )}</ul>`;
