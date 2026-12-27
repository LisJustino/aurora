import { segmented } from '../../ui/controls.js';
import { h } from '../../utils/dom.js';
import { hrefOf, inMenuOrder, screenOf } from '../navigation.js';
import { areaHelpButton } from '../area-help.js';
import { areaTitle } from './area-title.js';

/** Título e abas de Planejar. @param {string} current @param {any} [detail] à direita do título */
export const planHeader = (current, detail, prefs) =>
  h`<div class="page-title"><div class="title-help">${areaTitle('Planejar', current)}${areaHelpButton(current)}</div>${detail}</div>${segmented(
    'Planejar',
    inMenuOrder(prefs, ['calendario', 'listas', 'ano'], (id) => id).map((id) => ({
      title: screenOf(id).title,
      href: hrefOf(id),
      selected: id === current,
    })),
  )}`;
