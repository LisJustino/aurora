import { h } from '../utils/dom.js';
import { fullDayLabel, today } from '../utils/dates.js';
import { areaHead, areaTabs } from '../utils/area-tabs.js';
import { areaPageOf, areaPagePath } from '../features/area-pages.js';
import { routePathFor } from '../core/router.js';

const PATHS = {
  habitos: () => routePathFor(areaPagePath('habitos', 'habitos')),
  diario: () => routePathFor(areaPagePath('ciclo', 'diario')),
  ciclo: () => routePathFor(areaPagePath('ciclo', 'ciclo')),
};
const NAMES = { habitos: 'Hábitos', diario: 'Diário', ciclo: 'Ciclo' };

// "Cuidados" junta Hábitos, Diário e Ciclo. As três seguem sendo telas próprias (/habitos e /ciclo);
// este cabeçalho dá a elas o mesmo título e uma fileira de abas. `ui` diz se é uma página de detalhe.
// Quem chama diz quais áreas estão ligadas, para este módulo não depender do shell.
export function voceHead(current, { habits = true, cycle = true, actions = '', ui = null } = {}) {
  const route = current === 'habitos' ? 'habitos' : 'ciclo';
  const page = ui ? areaPageOf(route, ui) : null;
  const detail = page?.tab === current ? page : null;
  const ids = [habits ? 'habitos' : '', 'diario', cycle ? 'ciclo' : ''].filter(Boolean);
  return areaHead({
    title: detail ? detail.title : 'Cuidados',
    aside: actions || (detail ? '' : h`<span class="area-head-note">${fullDayLabel(today())}</span>`),
    back: detail ? { href: PATHS[current](), text: NAMES[current] } : null,
    tabs: areaTabs({
      label: 'Cuidados',
      current,
      items: ids.map((id) => ({ id, text: NAMES[id], href: PATHS[id]() })),
    }),
  });
}
