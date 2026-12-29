// As áreas: flutuam embaixo no celular e ficam na lateral no computador, que mostra também as páginas da área aberta.
import { lineIcon } from '../ui/line-icons.js';
import { $, h, raw } from '../utils/dom.js';
import { hrefOf, menuGroups, screenOf } from './navigation.js';

const ICONS = { Planejar: 'calendar', Finanças: 'wallet', Cuidados: 'heart' };

/** A última página aberta em cada área. Vale enquanto o app estiver aberto. */
const lastPage = new Map();

export function drawTabs({ settings, isMei, current }) {
  const tabs = menuGroups(settings, { isMei }).map(([group, screens]) => {
    const page = screens.find(({ id }) => id === current) || screens.find(({ id }) => id === screenOf(current)?.parent);
    const isHere = Boolean(page);
    if (page) lastPage.set(group, page.id);
    const last = screens.find(({ id }) => id === lastPage.get(group));
    // Na própria área, tocar de novo volta para a primeira página.
    const target = isHere || !last ? screens[0] : last;
    return { title: group, icon: ICONS[group], id: target.id, isHere, pages: isHere ? screens : [] };
  });
  tabs.unshift({ title: 'Hoje', icon: 'sun', id: 'hoje', isHere: current === 'hoje', pages: [] });
  const here = (isPage) => raw(` aria-current="${isPage ? 'page' : 'true'}"`);
  const open = screenOf(current)?.parent;
  const links = tabs.map(
    ({ title, icon, id, isHere, pages }) =>
      h`<a href="${hrefOf(id)}" data-link${isHere && here(!pages.length)}>${lineIcon(icon)}<span>${title}</span></a>${
        pages.length > 0 &&
        h`<div class="tab-pages" role="group" aria-label="${title}">${pages.map(
          (page) =>
            h`<a href="${hrefOf(page.id)}" data-link${[current, open].includes(page.id) && here(page.id === current)}>${page.title}</a>`,
        )}</div>`
      }`,
  );
  $('#tabs').innerHTML = h`${links}`.s;
}
