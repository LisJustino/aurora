import { avatarFace } from '../ui/avatar.js';
import { dayShare, daySummary } from '../features/day/items.js';
import { hasNews } from '../features/latest-news.js';
import { duo, icon } from '../ui/icons.js';
import { logo, sun } from '../ui/sun.js';
import { $, $$, h, raw } from '../utils/dom.js';
import { GROUP_ICONS, hrefOf, menuGroups, screenOf } from './navigation.js';

/** @param {{ content?: any, idle?: boolean }} [options] `idle` é a casca sem conta: nada nela responde ao toque */
export const appShell = ({ content = '', idle = false } = {}) => h`
<button class="skip-link visually-hidden-focusable" type="button" data-action="skip">Pular para o conteúdo</button>
<div class="app">
  <div class="offcanvas-lg offcanvas-start side" tabindex="-1" id="menu"${idle && raw(' inert')}>
    <div class="side-inner">
      <nav class="side-scroll" id="menu-links" aria-label="Telas"></nav>
      <section class="dropup account-bar" aria-label="Conta">
        <button type="button" data-bs-toggle="dropdown" data-bs-offset="0,8" aria-expanded="false">
          <span class="avatar" aria-hidden="true"></span><span class="account-name"></span>
          <span class="visually-hidden">, sua conta</span>${icon('chevron-expand')}
        </button>
        <div class="dropdown-menu account-menu"></div>
      </section>
    </div>
  </div>
  <div>
    <header class="topbar"${idle && raw(' inert')}>
      <button class="menu-button" type="button" data-bs-toggle="offcanvas" data-bs-target="#menu" aria-label="Abrir menu">
        <span></span><span></span><span></span><i class="new-dot" hidden></i>
      </button>
      <a class="word" href="${hrefOf('hoje')}" data-link>${logo()}</a>
      <div class="dropdown">
        <button class="avatar" type="button" data-bs-toggle="dropdown" data-bs-offset="0,10" aria-expanded="false"
          aria-label="Sua conta"></button>
        <div class="dropdown-menu dropdown-menu-end account-menu"></div>
      </div>
    </header>
    <div id="save-status" role="status"></div>
    <div class="pull-area"><div id="pull-notice" role="status"></div></div>
    <main class="page" id="page"${idle && raw(' aria-busy="true"')}>${content}</main>
  </div>
  <div class="action-dock" id="dock" role="region" aria-label="Lançar" hidden>${[
    ['out', 'arrow-up-right', 'Gastei'],
    ['in', 'arrow-down-left', 'Recebi'],
    ['tr', 'arrow-left-right', 'Transferi'],
  ].map(
    ([type, drawing, title]) =>
      h`<button type="button" data-action="launch" data-type="${type}">${icon(drawing)}${title}</button>`,
  )}</div>
  <div class="bottom-fade" id="bottom-fade" hidden></div>
  <form class="capture" id="capture" aria-label="Adicionar" hidden>
    <div class="capture-preview" id="capture-preview" aria-live="polite"></div>
    <div class="capture-box">
      <input id="capture-text" autocomplete="off" enterkeyhint="done" maxlength="200"
        placeholder="Escreva o que precisa fazer" aria-label="Escreva o que precisa fazer">
      <button aria-label="Adicionar">${icon('plus-lg')}</button>
    </div>
  </form>
</div>
<main id="whole" hidden></main>`;

const whenCurrent = (id, current) => (id === current ? raw(' aria-current="page"') : '');

/** Uma área do menu: o nome e as telas dela, num caminho de pontos. */
const menuGroup = (group, screens, current) => h`<h2>${duo(GROUP_ICONS[group])}${group}</h2>
  <div class="side-path">${screens.map(
    ({ id, title }) =>
      h`<a class="side-link side-step" href="${hrefOf(id)}" data-link${whenCurrent(id, current)}>${title}</a>`,
  )}</div>`;

const menuLink = (screen, current, content = '') => {
  const active = whenCurrent(screen.id, current);
  return h`<a class="side-link" href="${hrefOf(screen.id)}" data-link${active}>${screen.icon && duo(screen.icon)}${screen.title}${content}</a>`;
};

export function drawMenu({ items, settings, current, isMei }) {
  const { left, total } = daySummary(items);
  const today = screenOf('hoje');
  const isNew = hasNews(settings);
  $('.menu-button').ariaLabel = isNew ? 'Abrir menu, tem novidade' : 'Abrir menu';
  $('.menu-button .new-dot').hidden = !isNew;
  $('#menu-links').innerHTML = h`
    <div class="side-head"><a class="word" href="${hrefOf('hoje')}" data-link>${logo()}</a></div>
    <a class="side-link side-search" href="${hrefOf('buscar')}" data-link
      aria-keyshortcuts="/ Control+K Meta+K"${whenCurrent('buscar', current)}>${icon('search')}Buscar<kbd aria-hidden="true">/</kbd></a>
    <a class="side-link side-today" href="${hrefOf('hoje')}" data-link${whenCurrent(today.id, current)}>${sun(4, total ? Math.round(dayShare(items) * 4) : 4)}Hoje${
      left > 0 && h`<em aria-label="${left} para resolver">${left}</em>`
    }</a>
    ${menuGroups(settings, { isMei }).map(([group, screens]) => menuGroup(group, screens, current))}
    <div class="side-foot">${menuLink(
      screenOf('novidades'),
      current,
      isNew && h`<i class="new-dot" role="img" aria-label="Tem novidade"></i>`,
    )}</div>`.s;
}

export function drawAccount({ name, detail, photo }) {
  $$('.account-menu').forEach((menu) => {
    menu.innerHTML = h`<div class="account-who"><span class="avatar" aria-hidden="true"></span>
      <div><b>${name}</b><small>${detail}</small></div></div>
      ${['perfil', 'ajustes'].map((id) => {
        const { title, icon: drawing } = screenOf(id);
        return h`<a class="dropdown-item" href="${hrefOf(id)}" data-link>${duo(drawing)}${title}</a>`;
      })}
      <a class="dropdown-item" href="${hrefOf('acessibilidade')}" data-link>${duo('palette')}Aparência</a>
      <hr class="dropdown-divider">
      <button class="dropdown-item" type="button" data-action="sign-out">${duo('door-open')}Sair da conta</button>`.s;
  });
  $$('.app .avatar').forEach((avatar) => {
    avatar.innerHTML = h`${avatarFace({ name, photo })}`.s;
  });
  $('.account-name').textContent = name;
}
