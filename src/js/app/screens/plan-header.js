import { segmented } from '../../ui/controls.js';
import { hrefOf, inMenuOrder, screenOf } from '../navigation.js';
import { areaHelpButton } from '../area-help.js';
import { areaHeader } from './area-title.js';

/** Título e abas de Planejar. @param {string} current @param {any} [detail] à direita do título */
export const planHeader = (current, detail, prefs) =>
  areaHeader({
    area: 'Planejar',
    help: areaHelpButton(current),
    tabs: segmented(
      'Planejar',
      inMenuOrder(prefs, ['calendario', 'listas', 'ano'], (id) => id).map((id) => ({
        title: screenOf(id).title,
        href: hrefOf(id),
        selected: id === current,
      })),
    ),
    detail,
    isBeside: true,
  });
