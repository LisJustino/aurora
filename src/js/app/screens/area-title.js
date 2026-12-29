import { h } from '../../utils/dom.js';

/** O título é a área, com as abas dela embaixo. @param {string} area */
export const areaTitle = (area) => h`<h1 tabindex="-1">${area}</h1>`;

/**
 * O alto de uma área: título, páginas e, se houver, o período. No computador fica tudo numa linha, com as páginas no meio.
 * @param {{ area: string, help: any, tabs: any, detail?: any, isBeside?: boolean }} options
 *   `isBeside` deixa o período ao lado do título no celular. Sem ele, vai abaixo das páginas
 */
export const areaHeader = ({ area, help, tabs, detail, isBeside }) =>
  h`<div class="area-head ${isBeside && 'is-beside'}"><div class="title-help">${areaTitle(area)}${help}</div>${tabs}${
    detail && h`<div class="area-period">${detail}</div>`
  }</div>`;
