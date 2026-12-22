import { h, raw } from './dom.js';
import { icon } from './icons.js';

// Abas de uma área: uma fileira só, sempre no mesmo lugar, logo abaixo do título.
export function areaTabs({ label, items, current }) {
  return h`<nav class="area-tabs" aria-label="${label}">${items.map(
    ({ id, text, href }) =>
      h`<a class="area-tab" href="${href}" data-area-tab="${id}" ${id === current ? raw('aria-current="page"') : ''}>${text}</a>`,
  )}</nav>`;
}

// Topo de uma área: título, o que vai à direita dele e, embaixo, as abas. Numa página de detalhe
// (`back`: { href, text }) entra o voltar e as abas saem.
export function areaHead({ title, aside = '', back = null, tabs = '' }) {
  return h`<header class="screen-head area-head">${
    back ? h`<a class="area-back" href="${back.href}">${icon('chevLeft', 16)}${back.text}</a>` : ''
  }<h1>${title}</h1>${aside}</header>${back ? '' : tabs}`;
}

// Cartão com os atalhos para as páginas de detalhe da aba, sempre no fim dela.
export function areaLinks(label, items) {
  return h`<nav class="card area-sum area-links" aria-label="${label}"><ul>${items.map(
    ({ text, note = '', href }) =>
      h`<li class="area-sum-line"><a class="area-sum-row" href="${href}"><span class="grow">${text}${
        note ? h`<small>${note}</small>` : ''
      }</span>${icon('chevRight', 16)}</a></li>`,
  )}</ul></nav>`;
}
