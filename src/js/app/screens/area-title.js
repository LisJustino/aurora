import { h } from '../../utils/dom.js';

/** O título é a área, com as abas dela embaixo. @param {string} area */
export const areaTitle = (area) => h`<h1 tabindex="-1">${area}</h1>`;
