import { avatarFace } from '../ui/avatar.js';
import { hasNews } from '../features/latest-news.js';
import { duo, icon } from '../ui/icons.js';
import { lineIcon } from '../ui/line-icons.js';
import { logo } from '../ui/sun.js';
import { $, $$, h, raw } from '../utils/dom.js';
import { hrefOf, screenOf } from './navigation.js';
import { drawTabs } from './tab-bar.js';

/** @param {{ content?: any, idle?: boolean }} [options] `idle` é a casca sem conta: nada nela responde ao toque */
export const appShell = ({ content = '', idle = false } = {}) => h`
<button class="skip-link visually-hidden-focusable" type="button" data-action="skip">Pular para o conteúdo</button>
<div class="app">
  <div>
    <header class="topbar"${idle && raw(' inert')}>
      <a class="word" href="${hrefOf('hoje')}" data-link>${logo()}</a>
      <div class="top-tools">
        <a href="${hrefOf('buscar')}" data-link aria-label="Buscar">${lineIcon('search')}</a>
        <a href="${hrefOf('novidades')}" data-link class="top-news" aria-label="Novidades">${lineIcon('party-popper')}<i class="new-dot" hidden></i></a>
      </div>
      <button type="button" class="tab-add" data-action="open-add" aria-label="Adicionar">${lineIcon('plus')}</button>
      <div class="dropdown">
        <button class="avatar" type="button" data-bs-toggle="dropdown" data-bs-offset="0,10" aria-expanded="false"
          aria-label="Sua conta"></button>
        <div class="dropdown-menu dropdown-menu-end account-menu"></div>
      </div>
    </header>
    <div id="save-status" role="status"></div>
    <div class="pull-area"><div id="pull-notice" role="status"></div></div>
    <main class="page" id="page"${idle && raw(' aria-busy="true"')}>${content}</main>
    <button class="btn btn-light capture-open" id="capture-open" type="button" hidden>${icon('plus-lg')}<span></span></button>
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
  <nav class="tab-bar" id="tabs" aria-label="Áreas"${idle && raw(' inert')}></nav>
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

export function drawMenu({ settings, current, isMei = false }) {
  const isNew = hasNews(settings);
  $('.top-news').ariaLabel = isNew ? 'Novidades, tem novidade' : 'Novidades';
  $('.top-news .new-dot').hidden = !isNew;
  for (const link of $$('.top-tools a')) {
    if (link.getAttribute('href') === hrefOf(current)) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  drawTabs({ settings, isMei, current });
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
}
