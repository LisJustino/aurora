import { h } from '../../utils/dom.js';

/** O título é a área, com as abas dela embaixo. A cor vem da área (`tone`), se houver. @param {string} area @param {string} [tone] */
export const areaTitle = (area, tone = '') =>
  h`<h1 tabindex="-1" class="area-title${tone ? ` area-${tone}` : ''}">${area}</h1>`;
