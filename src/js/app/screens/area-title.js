import { pageTitles } from '../../ui/controls.js';
import { h } from '../../utils/dom.js';
import { areaHelpButton } from '../area-help.js';
import { hrefOf, inMenuOrder, screenOf } from '../navigation.js';

/**
 * O alto de uma área: as páginas dela, o período, se houver, e a ajuda.
 * @param {{ area: string, current: string, pages: string[], prefs: any, detail?: any }} options `pages` são os `id` das telas
 */
export const areaHeader = ({ area, current, pages, prefs, detail }) =>
  h`<div class="area-head">${pageTitles(
    area,
    inMenuOrder(prefs, pages, (id) => id).map((id) => ({
      title: screenOf(id).title,
      href: hrefOf(id),
      selected: id === current,
    })),
  )}${detail && h`<div class="area-period">${detail}</div>`}${areaHelpButton(current)}</div>`;
