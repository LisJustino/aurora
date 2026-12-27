import { h } from '../../utils/dom.js';
import { screenOf } from '../navigation.js';

/** No celular o título é a área, com as abas embaixo. No computador não há abas, e ele é a própria tela. @param {string} area @param {string} current */
export const areaTitle = (area, current) =>
  h`<h1 tabindex="-1"><span class="title-area">${area}</span><span class="title-screen">${screenOf(current).title}</span></h1>`;
