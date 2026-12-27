// @ts-check
import { dataset, h } from '../utils/dom.js';
import { check } from './controls.js';
import { duo, icon } from './icons.js';

/**
 * Parte de uma tela: título, total opcional à direita e o conteúdo.
 * @param {string} title
 * @param {any} content
 * @param {any} [detail]
 */
export const block = (title, content, detail) =>
  h`<section class="block"><h2>${title}${detail && h`<span>${detail}</span>`}</h2>${content}</section>`;

/** @param {any[]} rows */
export const list = (rows) => h`<ul class="list">${rows}</ul>`;

/**
 * Linha de lista. Com `href` ou `data`, a linha toda é o alvo do toque.
 * @param {{ title: any, note?: any, lead?: any, trail?: any, date?: string, href?: string, danger?: boolean,
 *   data?: Record<string, string | number>, current?: boolean }} row `current` é o link do que já está aberto ao lado
 */
export function listRow({ title, note, lead, trail, date, href, danger, data, current }) {
  const classes = `list-row ${date !== undefined ? 'has-date' : ''} ${danger ? 'is-danger' : ''}`.trim();
  const opens = href || data;
  const content = h`${date !== undefined && h`<time>${date}</time>`}${lead}
    <span><b>${title}</b>${note && h`<small>${note}</small>`}</span>${trail ?? (opens && icon('chevron-right'))}`;
  if (href)
    return h`<li><a class="${classes}" href="${href}" data-link${current && h` aria-current="page"`}>${content}</a></li>`;
  if (data) return h`<li><button class="${classes}" type="button"${dataset(data)}>${content}</button></li>`;
  return h`<li class="${classes}">${content}</li>`;
}

/**
 * Item de uma lista sua: o círculo marca, o nome abre e a alça muda a ordem.
 * @param {{ id: string, title: string, done: boolean, icon?: string, when?: string, movable?: boolean }} item
 */
export const listItemRow = ({ id, title, done, icon: drawing, when, movable }) =>
  h`<li class="list-row is-compact is-editable ${done && 'is-done'}" data-item="${id}">${check({
    title,
    done,
    data: { action: 'item', id },
  })}<button class="item-open" type="button" data-action="open-item" data-id="${id}" aria-label="Editar ${title}">${
    drawing && duo(drawing)
  }<span><b>${title}</b>${when && h`<small>${when}</small>`}</span></button>${
    movable &&
    h`<button class="icon-button is-quiet grip" type="button" data-grip aria-label="Mover ${title}. Use as setas para cima e para baixo">${icon('grip-vertical')}</button>`
  }</li>`;

/** @param {{ icon?: string, drawing?: any, title: string, text: string, actions?: any }} state `drawing` é um dos `DRAWINGS`, no lugar do ícone */
export const emptyState = ({ icon: name, drawing, title, text, actions }) =>
  h`<section class="empty-state">${drawing || (name && duo(name))}<h2>${title}</h2><p>${text}</p>${actions && h`<div class="actions">${actions}</div>`}</section>`;
