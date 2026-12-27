import { isAreaOn } from '../../features/cycle/access.js';
import { segmented } from '../../ui/controls.js';
import { h } from '../../utils/dom.js';
import { hrefOf, inMenuOrder, screenOf } from '../navigation.js';
import { areaHelpButton } from '../area-help.js';
import { areaTitle } from './area-title.js';

/** Título e abas de Cuidados. @param {string} current @param {{ areas: any, profile: any }} settings */
export const careHeader = (current, { areas, profile, prefs }) =>
  h`<div class="page-title"><div class="title-help">${areaTitle('Cuidados', current)}${areaHelpButton(current)}</div></div>${segmented(
    'Cuidados',
    inMenuOrder(prefs, ['habitos', 'diario', 'ciclo'], (id) => id)
      .map(screenOf)
      .filter(({ id, area }) => id === current || !area || isAreaOn(areas, area, profile))
      .map(({ id, title }) => ({ title, href: hrefOf(id), selected: id === current })),
  )}`;
