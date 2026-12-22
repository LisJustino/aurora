// Menu ☰ do celular: todas as áreas num lugar só, e cada área abre as próprias páginas ali mesmo.
// Os endereços vêm das páginas de cada área, então uma página nova entra aqui só pelo id.
import { h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { brl } from '../utils/currency.js';
import { shouldShowReleaseNotes } from '../features/release-notes.js';
import { areaPage, areaPageOf, areaPagePath } from '../features/area-pages.js';
import {
  FINANCE_TABS,
  financePage,
  financePagePath,
  financePageTitle,
  financeParent,
} from '../features/finance/pages.js';
import { routePathFor } from '../core/router.js';
import { cardInfo, isCredit } from './finance-view-base.js';
import { closeBtn } from './dialogs.js';
import { navAreas } from './shell.js';
import { S, ui } from './state.js';

const PLAN_PAGES = ['semana', 'mes', 'ano', 'listas', 'um-dia', 'rotinas', 'revisao'];
const CARE_PAGES = [
  ['habitos', 'habitos'],
  ['ciclo', 'diario'],
  ['ciclo', 'ciclo'],
  ['habitos', 'constancia'],
  ['habitos', 'conquistas'],
];
const PAGE_ICONS = {
  semana: 'calendarWeek',
  mes: 'calendarEvent',
  ano: 'flag',
  listas: 'menuListCheck',
  'um-dia': 'lightbulb',
  rotinas: 'repeat',
  revisao: 'clockHistory',
  resumo: 'pie',
  extrato: 'receipt',
  orcamento: 'speedometer',
  contas: 'bank',
  cartoes: 'card',
  mei: 'shop',
  fixos: 'repeat',
  objetivos: 'piggy',
  relatorios: 'chart',
  habitos: 'checkCircle',
  diario: 'journalHeart',
  ciclo: 'flower',
  constancia: 'flame',
  conquistas: 'bone',
};
const page = (route, id) => ({ key: `${route}/${id}`, text: areaPage(route, id).title, path: areaPagePath(route, id) });

function financePages() {
  const { accounts } = S.finance;
  const cards = accounts.filter(isCredit);
  const cardsNote =
    cards.length && !ui.financeValuesHidden ? brl(cards.reduce((sum, card) => sum + cardInfo(card).used, 0)) : '';
  const hasMei = accounts.some((account) => Array.isArray(account.mei));
  const ids = ['cartoes', ...(hasMei ? ['mei'] : []), 'fixos', 'objetivos', 'relatorios'];
  return [...FINANCE_TABS, ...ids.map((id) => [id, financePageTitle(id)])].map(([id, text]) => ({
    key: `financas/${id}`,
    text,
    path: financePagePath(id),
    note: id === 'cartoes' ? cardsNote : '',
  }));
}

// Página aberta agora. Uma página que não está no menu marca a aba de onde ela sai.
function currentKeys() {
  if (ui.route === 'financas') {
    const id = financePage(ui.finTab);
    return [`financas/${id}`, `financas/${financeParent(id)?.[0] || id}`];
  }
  const current = areaPageOf(ui.route, ui);
  return current ? [`${ui.route}/${current.id}`, `${ui.route}/${current.tab || current.id}`] : [];
}

export function dlgNavMenu() {
  const { items, habits, cycle } = navAreas();
  const pagesOf = {
    planejar: () => PLAN_PAGES.map((id) => page('planejar', id)),
    financas: financePages,
    cuidados: () =>
      CARE_PAGES.filter(([route, id]) => (route === 'habitos' ? habits : id !== 'ciclo' || cycle)).map((args) =>
        page(...args),
      ),
  };
  const keys = currentKeys();
  const link = ({ path, current, content, className }) => h`<a class="${className}" href="${routePathFor(path)}"
    data-action="app-menu-go" data-route="${path}" ${current ? raw('aria-current="page"') : ''}>${content}</a>`;
  const area = ({ id, label, icon: iconName, voce }) => {
    const pages = pagesOf[voce ? 'cuidados' : id]?.() || [];
    const open = voce ? ['habitos', 'ciclo'].includes(ui.route) : ui.route === id;
    const head = h`<span class="nav-menu-icon" data-area="${voce ? 'cuidados' : id}" aria-hidden="true">${icon(iconName, 20)}</span><span
      class="grow">${label}</span>`;
    if (!pages.length)
      return h`<li>${link({ path: id, current: ui.route === id, className: 'nav-menu-area', content: head })}</li>`;
    const currentKey = keys.find((key) => pages.some((item) => item.key === key));
    return h`<li><details name="nav-menu" ${open ? raw('open') : ''}><summary class="nav-menu-area">${head}${icon('chevDown', 18, 'nav-menu-chev')}</summary><ul>${pages.map(
      ({ key, text, path, note }) =>
        h`<li>${link({
          path,
          current: key === currentKey,
          className: 'nav-menu-page',
          content: h`<span class="nav-menu-icon" data-area="${voce ? 'cuidados' : id}" aria-hidden="true">${icon(PAGE_ICONS[key.split('/')[1]] || 'chevRight', 18)}</span><span class="grow">${text}</span>${note ? h`<span class="nav-menu-note">${note}</span>` : ''}`,
        })}</li>`,
    )}</ul></details></li>`;
  };
  return h`<div class="dlg-body nav-menu"><div class="nav-menu-head"><h2 id="dt">Menu</h2>${closeBtn}</div>
    <button type="button" class="nav-menu-search" data-action="search-open">${icon('search', 18)}<span>Buscar no Aurora</span></button>
    <nav aria-label="Todas as páginas"><ul class="nav-menu-list">${items.map(area)}</ul></nav>
    <div class="nav-menu-foot">${
      shouldShowReleaseNotes(S.settings)
        ? h`<button type="button" class="nav-menu-area" data-action="release-notes-open"><span
      class="nav-menu-icon" aria-hidden="true">${icon('sparkles', 20)}</span><span class="grow">Novidades</span></button>`
        : ''
    }${link({
      path: 'config',
      current: ui.route === 'config',
      className: 'nav-menu-area',
      content: h`<span class="nav-menu-icon" aria-hidden="true">${icon('gear', 20)}</span><span class="grow">Ajustes</span>`,
    })}</div></div>`;
}
