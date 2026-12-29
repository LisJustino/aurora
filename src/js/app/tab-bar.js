// As áreas: flutuam embaixo no celular e ficam no meio do topo no computador. As páginas de cada área ficam nas abas do topo dela.
import { lineIcon } from '../ui/line-icons.js';
import { $, h, raw } from '../utils/dom.js';
import { hrefOf, menuGroups } from './navigation.js';

const ICONS = { Planejar: 'calendar', Finanças: 'wallet', Cuidados: 'heart' };

/** A última página aberta em cada área. Vale enquanto o app estiver aberto. */
const lastPage = new Map();

export function drawTabs({ settings, isMei, current }) {
  const tabs = menuGroups(settings, { isMei }).map(([group, screens]) => {
    const isHere = screens.some(({ id }) => id === current);
    if (isHere) lastPage.set(group, current);
    const last = screens.find(({ id }) => id === lastPage.get(group));
    // Na própria área, tocar de novo volta para a primeira página.
    const target = isHere || !last ? screens[0] : last;
    return { title: group, icon: ICONS[group], id: target.id, isHere };
  });
  tabs.unshift({ title: 'Hoje', icon: 'sun', id: 'hoje', isHere: current === 'hoje' });
  const links = tabs.map(
    ({ title, icon, id, isHere }) =>
      h`<a href="${hrefOf(id)}" data-link${isHere && raw(' aria-current="page"')}>${lineIcon(icon)}<span>${title}</span></a>`,
  );
  $('#tabs').innerHTML = h`${links}`.s;
}
