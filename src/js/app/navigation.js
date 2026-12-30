// @ts-check
// Telas do app e o endereço de cada uma. Link salvo e atalho de antes continuam valendo.
import { isAreaOn } from '../features/cycle/access.js';

/**
 * @typedef {object} Screen
 * @property {string} id
 * @property {string} path
 * @property {string} title
 * @property {string} [icon]
 * @property {string} [group]
 * @property {string} [parent] a tela de onde esta abre, para o menu continuar mostrando a área
 * @property {string} [area] área que precisa estar ligada na conta
 */

// Os endereços do app. O resto do site são páginas prontas, e _redirects diz a mesma coisa ao servidor.
export const OWN_PATHS = [
  '/inicio',
  '/planejar',
  '/financas',
  '/habitos',
  '/ciclo',
  '/buscar',
  '/ajustes',
  '/ajustes/perfil',
  '/ajustes/aparencia',
  '/ajustes/rotina',
  '/ajustes/inicio',
  '/ajustes/areas',
  '/ajustes/dados',
  '/ajustes/privacidade',
  '/ajustes/ajuda',
  '/ajustes/agendas',
  '/ajustes/apoio',
  '/ajustes/conta',
  '/entrar',
  '/criar-conta',
  '/esqueci-senha',
  '/nova-senha',
];

/** @type {Screen[]} */
const SCREENS = [
  { id: 'hoje', path: '/inicio', title: 'Hoje' },
  { id: 'comeco', path: '/inicio?tela=comeco', title: 'Começar' },
  { id: 'calendario', path: '/planejar', title: 'Calendário', icon: 'calendar3', group: 'Planejar' },
  { id: 'listas', path: '/planejar?tela=listas', title: 'Listas', icon: 'clipboard2-check', group: 'Planejar' },
  { id: 'ano', path: '/planejar?tela=ano', title: 'Ano', icon: 'flag', group: 'Planejar' },
  { id: 'semana', path: '/planejar?tela=fechar-semana', title: 'Fechar a semana', icon: 'sun', parent: 'calendario' },
  { id: 'virada', path: '/planejar?tela=fechar-ano', title: 'Fechar o ano', icon: 'flag', parent: 'ano' },
  { id: 'buscar', path: '/buscar', title: 'Buscar', icon: 'search' },
  { id: 'mes', path: '/financas', title: 'Mês', icon: 'pie-chart', group: 'Finanças', area: 'finances' },
  {
    id: 'gastos',
    path: '/financas?tela=gastos',
    title: 'Gastos',
    icon: 'bar-chart',
    group: 'Finanças',
    area: 'finances',
  },
  {
    id: 'contas',
    path: '/financas?tela=contas',
    title: 'Contas',
    icon: 'credit-card',
    group: 'Finanças',
    area: 'finances',
  },
  {
    id: 'planos',
    path: '/financas?tela=planos',
    title: 'Planos',
    icon: 'piggy-bank',
    group: 'Finanças',
    area: 'finances',
  },
  {
    id: 'mei',
    path: '/financas?tela=mei',
    title: 'MEI',
    icon: 'briefcase',
    group: 'Finanças',
    area: 'finances',
    parent: 'contas',
  },
  { id: 'lancamentos', path: '/financas?tela=lancamentos', title: 'Lançamentos', icon: 'cash-coin', parent: 'mes' },
  { id: 'fatura', path: '/financas?tela=fatura', title: 'Fatura', icon: 'credit-card', parent: 'contas' },
  {
    id: 'extrato',
    path: '/financas?tela=trazer-extrato',
    title: 'Trazer extrato',
    icon: 'file-earmark-arrow-down',
    parent: 'contas',
  },
  { id: 'habitos', path: '/habitos', title: 'Hábitos', icon: 'heart', group: 'Cuidados', area: 'habits' },
  {
    id: 'diario',
    path: '/ciclo?tela=diario',
    title: 'Diário',
    icon: 'chat-square-text',
    group: 'Cuidados',
    area: 'diary',
  },
  {
    id: 'ciclo',
    path: '/ciclo',
    title: 'Ciclo',
    icon: 'droplet',
    group: 'Cuidados',
    area: 'cycle',
  },
  {
    id: 'ciclo-historico',
    path: '/ciclo?tela=historico',
    title: 'Histórico e previsões',
    parent: 'ciclo',
    icon: 'calendar-heart',
    area: 'cycle',
  },
  {
    id: 'novidades',
    path: '/ajustes?tela=novidades',
    title: 'Novidades',
    icon: 'party-popper',
  },
  { id: 'ajustes', path: '/ajustes', title: 'Ajustes', icon: 'gear' },
  { id: 'perfil', path: '/ajustes/perfil', title: 'Perfil', icon: 'person' },
  { id: 'apagar', path: '/ajustes/perfil?tela=apagar', title: 'Apagar conta', icon: 'trash3' },
  { id: 'partes', path: '/ajustes/areas', title: 'Áreas e menu', icon: 'eye' },
  { id: 'acessibilidade', path: '/ajustes/aparencia', title: 'Aparência', icon: 'palette' },
  { id: 'lembretes', path: '/ajustes?tela=lembretes', title: 'Avisos e agenda', icon: 'bell' },
  { id: 'categorias', path: '/ajustes?tela=categorias', title: 'Categorias', icon: 'tag', area: 'finances' },
  { id: 'dados', path: '/ajustes/dados', title: 'Dados e segurança', icon: 'cloud-arrow-down' },
  { id: 'lixeira', path: '/ajustes/dados?tela=lixeira', title: 'Lixeira', icon: 'trash3' },
  { id: 'ajuda', path: '/ajustes/ajuda', title: 'Ajuda', icon: 'chat-dots' },
];

// Páginas do app anterior que mudaram de nome. As que saíram abrem a primeira tela da área.
const RENAMED = new Map([
  ['compartilhadas', 'listas'],
  ['modelos', 'listas'],
  ['preparar', 'fechar-semana'],
  ['extrato', 'lancamentos'],
  ['cartoes', 'fatura'],
  ['orcamento', 'planos'],
  ['limites', 'gastos'],
  ['fixos', 'planos'],
  ['objetivos', 'planos'],
]);

// Telas que viraram parte de outra. O endereço antigo abre a que ficou com o assunto.
const JOINED = new Map([
  ['/ajustes/rotina', '/ajustes/aparencia'],
  ['/ajustes/agendas', '/ajustes?tela=lembretes'],
]);

const byId = new Map(SCREENS.map((screen) => [screen.id, screen]));
export const screenOf = (id) => byId.get(id);

/** @param {{ pathname: string, search: string }} location */
export function screenFromLocation({ pathname, search }) {
  const path = pathname.replace(/\/$/, '');
  const query = new URLSearchParams(search);
  const tab = query.get('tela') || query.get('section') || '';
  const exact = tab && SCREENS.find((screen) => screen.path === `${path}?tela=${RENAMED.get(tab) || tab}`);
  const root = `/${path.split('/')[1] || ''}`;
  return (
    exact ||
    SCREENS.find((screen) => screen.path === (JOINED.get(path) || path)) ||
    SCREENS.find((screen) => screen.path === root) ||
    SCREENS[0]
  );
}

const withPreview = (path) => `${path}${path.includes('?') ? '&' : '?'}preview`;
export const isPreview = (search = window.location.search) => new URLSearchParams(search).has('preview');

/**
 * Se o endereço é do app. A página inicial, os termos e os guias carregam inteiros.
 * @param {{ pathname: string, search?: string }} location
 */
export const isHere = ({ pathname, search = '' }) => isPreview(search) || OWN_PATHS.includes(pathname);

/** Voltar e avançar do navegador. */
export function onHistory(draw, signal) {
  window.addEventListener('popstate', () => (isHere(window.location) ? draw() : window.location.reload()), { signal });
}

export const hrefOf = (id) => {
  const { path } = byId.get(id) || SCREENS[0];
  return isPreview() ? withPreview(path) : path;
};

/** O desenho de cada grupo do menu. É fixo, porque a ordem das telas é da pessoa. */
export const GROUP_ICONS = { Planejar: 'calendar3', Finanças: 'pie-chart', Cuidados: 'heart' };

/** Grupos do menu, só com as áreas ligadas. */
/**
 * A ordem que a pessoa escolheu. O que ela nunca moveu fica onde nasceu, no fim.
 * @template T
 * @param {{ menuOrder?: string[] } | undefined} prefs
 * @param {T[]} entries
 * @param {(entry: T) => string} keyOf
 */
export function inMenuOrder(prefs, entries, keyOf) {
  const order = prefs?.menuOrder || [];
  const place = (entry) => (order.includes(keyOf(entry)) ? order.indexOf(keyOf(entry)) : order.length);
  return [...entries].sort((a, b) => place(a) - place(b));
}

/** @param {any} settings @param {{ isMei: boolean }} options MEI só aparece para quem é */
export function menuGroups({ areas, profile, prefs }, { isMei }) {
  const groups = new Map();
  for (const screen of SCREENS) {
    if (screen.id === 'mei' && !isMei) continue;
    if (!screen.group || (screen.area && !isAreaOn(areas, screen.area, profile))) continue;
    groups.set(screen.group, [...(groups.get(screen.group) || []), screen]);
  }
  return inMenuOrder(prefs, [...groups], ([group]) => group).map(([group, screens]) => [
    group,
    inMenuOrder(prefs, screens, ({ id }) => id),
  ]);
}

/** Guarda a ordem nova de um conjunto sem mexer na dos outros. */
export function setMenuOrder({ settings }, keys) {
  const others = (settings.prefs.menuOrder || []).filter((key) => !keys.includes(key));
  settings.prefs.menuOrder = [...others, ...keys];
}
